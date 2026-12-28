#!/usr/bin/env bash
set -euo pipefail
PC_DIR="$(cd "$(dirname "$0")" && pwd)"
JAR="$PC_DIR/PolarFrontierPC.jar"
if [ ! -f "$JAR" ]; then
  TMP_CLS="$(mktemp -d)"
  trap 'rm -rf "$TMP_CLS"' EXIT
  javac -encoding UTF-8 --release 11 -cp "$PC_DIR/lib/jsch-0.2.21.jar" -d "$TMP_CLS" "$PC_DIR/PolarFrontierPC.java" "$PC_DIR/VpsDeployer.java"
  mkdir "$TMP_CLS/server"
  cp "$PC_DIR/../server/relay.py" "$PC_DIR/../server/install.sh" "$TMP_CLS/server/"
  echo "Class-Path: lib/jsch-0.2.21.jar" > "$TMP_CLS/MANIFEST.txt"
  jar --create --file "$JAR" --main-class PolarFrontierPC --manifest "$TMP_CLS/MANIFEST.txt" -C "$TMP_CLS" .
fi
exec java -jar "$JAR" --web "$PC_DIR/../web"
