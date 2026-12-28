#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="${ANDROID_HOME:?}/platform-tools:$PATH"
export ANDROID_SERIAL=${ANDROID_SERIAL:-emulator-5554}
[[ "$ANDROID_SERIAL" == emulator-* && $(adb shell getprop ro.product.cpu.abi) == x86_64 ]] || exit 1
pkg=site.bancasoma.photolab
model=${1:-compact}
out=build/results
if [[ $model == full ]];then
  out=build/full
  cache="${XDG_CACHE_HOME:-$HOME/.cache}/soma-photo-lab"
  mkdir -p "$cache"
  if [[ ! -f $cache/u2net.onnx ]];then
    curl -fsSL https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net.onnx -o "$cache/u2net.onnx.tmp"
    mv "$cache/u2net.onnx.tmp" "$cache/u2net.onnx"
  fi
  echo "8d10d2f3bb75ae3b6d527c77944fc5e7dcd94b29809d47a739a7a728a912b491  $cache/u2net.onnx" | sha256sum --check
fi
mkdir -p "$out"
./build.sh bench
adb install --no-incremental -r build/soma-foto-bench-x86_64.apk
adb shell run-as "$pkg" mkdir -p files
if [[ $model == full ]];then
  trap 'adb shell run-as "$pkg" rm -f files/full.onnx' EXIT
  adb shell -T run-as "$pkg" sh -c "'cat > files/full.onnx'" <"$cache/u2net.onnx"
fi
ids=(190819 205961 376464 414645 90946)
for id in "${ids[@]}";do
  file=$id.jpg
  if [[ ! -s "$out/$file" ]];then
    curl -fsSL "https://images.pexels.com/photos/$id/pexels-photo-$id.jpeg?auto=compress&cs=tinysrgb&w=900" -o "$out/$file.tmp"
    mv "$out/$file.tmp" "$out/$file"
  fi
  adb shell -T run-as "$pkg" sh -c "'cat > files/$file'" <"$out/$file"
done
adb shell am instrument -w -e model "$model" "$pkg/.Measurements" | tee "$out/measurements.txt"
grep -q 'INSTRUMENTATION_CODE: -1' "$out/measurements.txt"
grep -q "brush=ok" "$out/measurements.txt"
[[ $(grep -c '\.jpg,' "$out/measurements.txt") == 15 ]]
for id in "${ids[@]}";do
  adb exec-out run-as "$pkg" cat "files/$id.jpg.png" >"$out/$id.jpg.png"
  adb exec-out run-as "$pkg" cat "files/$id.jpg.scene.png" >"$out/$id.jpg.scene.png"
  [[ -s "$out/$id.jpg.png" && -s "$out/$id.jpg.scene.png" ]]
done
