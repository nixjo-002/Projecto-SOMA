#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="${ANDROID_HOME:?}/platform-tools:$PATH"
export ANDROID_SERIAL=${ANDROID_SERIAL:-emulator-5554}
[[ "$ANDROID_SERIAL" == emulator-* && $(adb shell getprop ro.product.cpu.abi) == x86_64 ]] || exit 1
pkg=site.bancasoma.photolab
out=build/sets
mkdir -p "$out"
./build.sh bench
adb install --no-incremental -r build/soma-foto-bench-x86_64.apk
adb shell run-as "$pkg" mkdir -p files/sets
sample(){
  if [[ ! -s "$out/$1.jpg" ]];then
    curl -fsSL "$2" -o "$out/$1.tmp"
    mv "$out/$1.tmp" "$out/$1.jpg"
  fi
  adb shell -T run-as "$pkg" sh -c "'cat > files/sets/$1.jpg'" <"$out/$1.jpg"
}
sample food 'https://images.pexels.com/photos/376464/pexels-photo-376464.jpeg?auto=compress&cs=tinysrgb&w=900'
sample perfume 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=900&q=85&fm=jpg'
sample large 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=2000&q=85&fm=jpg'
sample ceramic 'https://images.pexels.com/photos/1566308/pexels-photo-1566308.jpeg?auto=compress&cs=tinysrgb&w=900'
adb shell am instrument -w -e model sets "$pkg/.Measurements" | tee "$out/timing.txt"
grep -q 'INSTRUMENTATION_CODE: -1' "$out/timing.txt"
grep -q "profiles=ok" "$out/timing.txt"
grep -q "focus=ok" "$out/timing.txt"
grep -q "looks=ok" "$out/timing.txt"
for name in food perfume ceramic;do
  for style in MORNING PEARL CLAY WOOD MARBLE;do
    adb exec-out run-as "$pkg" cat "files/sets/$name-$style.png" >"$out/$name-$style.png"
    [[ -s "$out/$name-$style.png" ]]
    if [[ $style == WOOD || $style == MARBLE ]];then
      adb exec-out run-as "$pkg" cat "files/sets/$name-$style-brand.png" >"$out/$name-$style-brand.png"
      [[ -s "$out/$name-$style-brand.png" ]]
    fi
  done
done
for variant in detail MARBLE;do
  adb exec-out run-as "$pkg" cat "files/sets/large-$variant.png" >"$out/large-$variant.png"
  [[ -s "$out/large-$variant.png" ]]
done
