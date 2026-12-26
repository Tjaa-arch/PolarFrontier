#!/usr/bin/env bash
# Run the real TCP transport with one host, two players and a rejected fourth phone.
# Requires Python 3, a JDK and a private IPv4 interface. Android SDK is optional.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -f "$ANDROID_HOME/platforms/android-35/android.jar" ]]; then
    exec python3 "$root/android/tests/lan.py"
fi

# Only the @JavascriptInterface annotation depends on Android. Give javac its
# declaration on the test classpath, leaving the production transport intact.
python3 - "$root" <<'PY'
import os
from pathlib import Path
import runpy
import sys
import tempfile
import zipfile

root = Path(sys.argv[1])
with tempfile.TemporaryDirectory(dir=root.parent) as sdk:
    jar = Path(sdk) / "platforms/android-35/android.jar"
    jar.parent.mkdir(parents=True)
    with zipfile.ZipFile(jar, "w") as archive:
        archive.writestr("android/webkit/JavascriptInterface.java",
                         "package android.webkit; public @interface JavascriptInterface {}")
    os.environ["ANDROID_HOME"] = sdk
    runpy.run_path(str(root / "android/tests/lan.py"), run_name="__main__")
PY
