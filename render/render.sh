#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "Usage: bash render.sh <timeline.json> <out.mp4>" >&2
  exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

TIMELINE_JSON="$(node --input-type=commonjs -e "const p=require('path'); console.log(p.resolve(process.argv[1]))" "$1")"
OUT_MP4="$(node --input-type=commonjs -e "const p=require('path'); console.log(p.resolve(process.argv[1]))" "$2")"

if [ ! -f "$TIMELINE_JSON" ]; then
  echo "Error: timeline JSON not found: $TIMELINE_JSON" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT_MP4")"

CORES="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)"
if [ "$CORES" -lt 1 ] 2>/dev/null; then
  CORES=4
fi

FORMAT="$(node --input-type=commonjs -e "const fs=require('fs'); const d=JSON.parse(fs.readFileSync(process.argv[1],'utf8')); console.log(d.format || 'short');" "$TIMELINE_JSON")"

cd "$SCRIPT_DIR"

npx remotion render src/index.ts Main "$OUT_MP4" \
  --props="$TIMELINE_JSON" \
  --codec=h264 \
  --crf=18 \
  --muted \
  --timeout=120000 \
  --concurrency="$CORES"

if [ "$FORMAT" = "long" ]; then
  OUT_DIR="$(dirname "$OUT_MP4")"
  npx remotion still src/index.ts Thumbnail "$OUT_DIR/thumbnail.jpg" \
    --props="$TIMELINE_JSON" \
    --image-format=jpeg \
    --jpeg-quality=92 \
    --timeout=120000
fi
