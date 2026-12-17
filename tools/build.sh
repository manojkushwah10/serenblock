#!/bin/sh
# SerenBlock: Chrome Web Store ke liye zip banana.
# Chalayein:  sh tools/build.sh
# Pehle validate karta hai; fail ho to zip nahi banta.
set -e
cd "$(dirname "$0")/.."
node tools/validate.mjs
VERSION=$(node -p "require('./manifest.json').version")
OUT="dist/serenblock-$VERSION.zip"
mkdir -p dist
rm -f "$OUT"
# Sirf extension ki files: tools/, dist/, docs aur macOS kachra bahar
zip -r -9 -q "$OUT" . \
  -x "tools/*" "dist/*" "docs/*" "*.DS_Store" "__MACOSX/*" ".git/*" ".github/*" ".*" "*/.*" "_metadata/*" "*.md"
echo "Built $OUT ($(du -h "$OUT" | cut -f1))"
