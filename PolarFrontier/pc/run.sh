#!/usr/bin/env bash
set -euo pipefail
PC_DIR="$(cd "$(dirname "$0")" && pwd)"
JAR="$PC_DIR/PolarFrontierPC.jar"
if [ ! -f "$JAR" ]; then
  TMP_CLS="$(mktemp -d)"
  trap 'rm -rf "$TMP_CLS"' EXIT
  javac -encoding UTF-8 --release 11 -d "$TMP_CLS" "$PC_DIR/PolarFrontierPC.java"
  jar --create --file "$JAR" --main-class PolarFrontierPC -C "$TMP_CLS" .
fi
exec java -jar "$JAR" --web "$PC_DIR/../web"
