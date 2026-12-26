#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="${ANDROID_HOME:?}/platform-tools:$PATH"
export ANDROID_SERIAL=${ANDROID_SERIAL:-emulator-5554}
[[ "$ANDROID_SERIAL" == emulator-* && $(adb shell getprop ro.product.cpu.abi) == x86_64 ]] || exit 1
pkg=site.bancasoma.photolab
out=build/results
mkdir -p "$out"
./build.sh bench
adb install --no-incremental -r build/soma-foto-bench-x86_64.apk
adb shell run-as "$pkg" mkdir -p files
ids=(190819 205961 376464 414645 90946)
for id in "${ids[@]}";do
  file=$id.jpg
  if [[ ! -s "$out/$file" ]];then
    curl -fsSL "https://images.pexels.com/photos/$id/pexels-photo-$id.jpeg?auto=compress&cs=tinysrgb&w=900" -o "$out/$file.tmp"
    mv "$out/$file.tmp" "$out/$file"
  fi
  adb shell -T run-as "$pkg" sh -c "'cat > files/$file'" <"$out/$file"
done
adb shell am instrument -w "$pkg/.Measurements" | tee "$out/measurements.txt"
grep -q 'INSTRUMENTATION_CODE: -1' "$out/measurements.txt"
[[ $(grep -c '\.jpg,' "$out/measurements.txt") == 15 ]]
for id in "${ids[@]}";do
  adb exec-out run-as "$pkg" cat "files/$id.jpg.png" >"$out/$id.jpg.png"
  [[ -s "$out/$id.jpg.png" ]]
done
