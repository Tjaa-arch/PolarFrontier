#!/usr/bin/env bash
set -euo pipefail

# Usage: ANDROID_HOME=/path/to/sdk ./android/build.sh [web-directory] [output.apk]
here="$(cd "$(dirname "$0")" && pwd)"
root="$(dirname "$here")"
web="${1:-"$root/web"}"
output="${2:-"$root/../PolarFrontier.apk"}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
tools="$sdk/build-tools/${BUILD_TOOLS_VERSION:-35.0.0}"
platform="$sdk/platforms/android-35/android.jar"
key="${PF_DEBUG_KEY:-"$root/../.polarfrontier.debug.jks"}"
if [[ -z "$sdk" || ! -f "$platform" || ! -x "$tools/aapt2" ]]; then
    echo 'Укажите ANDROID_HOME. Нужны Android SDK Platform 35 и Build Tools 35.0.0.' >&2
    exit 1
fi
[[ -f "$web/index.html" ]] || { echo "Нет файла $web/index.html" >&2; exit 1; }
work="$(mktemp -d "$root/../.pf-build.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/classes"
"$tools/aapt2" compile --dir "$here/res" -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$here/AndroidManifest.xml" \
    -A "$web" -o "$work/game.apk" "$work/res.zip"

compiler=(javac)
if ! command -v javac >/dev/null; then
    compiler=(java -m jdk.compiler/com.sun.tools.javac.Main)
fi
"${compiler[@]}" -source 8 -target 8 -Xlint:-options -encoding UTF-8 -bootclasspath "$tools/core-lambda-stubs.jar:$platform" \
    -d "$work/classes" "$here/src/ru/polarfrontier/rts/"*.java
"$tools/d8" --min-api 23 --lib "$platform" --output "$work" \
    "$work/classes/ru/polarfrontier/rts/"*.class
(cd "$work" && zip -Xq game.apk classes.dex)
"$tools/zipalign" -f -P 16 4 "$work/game.apk" "$work/aligned.apk"

# A local development key, never included in source or game assets.
if [[ ! -f "$key" ]]; then
    (umask 077
    keytool -genkeypair -keystore "$key" -storepass android -alias androiddebugkey \
        -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
        -dname 'CN=Polar Frontier Debug,O=Android,C=XX' -noprompt)
fi
"$tools/apksigner" sign --ks "$key" --ks-key-alias androiddebugkey --ks-pass pass:android \
    --key-pass pass:android --v4-signing-enabled false --out "$work/signed.apk" "$work/aligned.apk"
"$tools/zipalign" -c -P 16 4 "$work/signed.apk"
"$tools/apksigner" verify --verbose "$work/signed.apk"
cp "$work/signed.apk" "$output"
echo "APK  $output"
