#!/usr/bin/env bash
# Private test builds only. No Expo prebuild, production keys or upload.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="${JAVA_HOME:?}/bin:${ANDROID_HOME:?}/build-tools/36.0.0:$PATH"
android="$ANDROID_HOME/platforms/android-36/android.jar"
cache="${XDG_CACHE_HOME:-$HOME/.cache}/soma-photo-lab"
mkdir -p "$cache"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out"/{classes,dex,assets,lib}
get() {
  if [[ ! -f "$cache/$1" ]]; then
    curl --fail --location --silent --show-error "$2" -o "$out/download"
    mv "$out/download" "$cache/$1"
  fi
  echo "$3  $cache/$1" | sha256sum --check
}
get ort.aar https://repo.maven.apache.org/maven2/com/microsoft/onnxruntime/onnxruntime-android/1.22.0/onnxruntime-android-1.22.0.aar 04a4617a9c797cf49225595e45b5546081cb34c86ac817581141577d3b7dbfe2
get u2netp.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx 309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8
cp "$cache/u2netp.onnx" "$out/assets/"
cp ../../frontend/public/catalog-demo/croissant.webp "$out/assets/ejemplo.webp"
cp scenes/*.webp "$out/assets/"
for doc in microsoft/onnxruntime/v1.22.0/{LICENSE,ThirdPartyNotices.txt} xuebinqin/U-2-Net/master/LICENSE;do
  name=${doc//\//-}
  if [[ ! -s "$cache/$name" ]]; then
    curl -fsSL "https://raw.githubusercontent.com/$doc" -o "$out/doc"
    mv "$out/doc" "$cache/$name"
  fi
  cp "$cache/$name" "$out/assets/"
done
unzip -oq "$cache/ort.aar" classes.jar 'jni/*' -d "$out"
cp AndroidManifest.xml "$out/"
sources=(UploadPhoto.java Cutout.java Studio.java Finish.java RetouchView.java SetDesign.java Signature.java Detail.java Inspector.java Focus.java Border.java)
if [[ ${1:-} == module ]]; then
  dest=${2:?}
  mkdir -p "$dest/src"
  cp "${sources[@]}" "$dest/src/"
  cp -r "$out"/{classes.jar,assets,jni} "$dest/"
  exit 0
fi
target=preview
if [[ ${1:-} == bench ]];then
  target=bench
  sources+=(Measurements.java)
  sed -i 's/<application /<application android:debuggable="true" /;s|</manifest>|  <instrumentation android:name=".Measurements" android:targetPackage="site.bancasoma.photolab"/>\n</manifest>|' "$out/AndroidManifest.xml"
fi
javac --release 11 -encoding UTF-8 -cp "$android:$out/classes.jar" -d "$out/classes" "${sources[@]}"
d8 --lib "$android" --min-api 28 --output "$out/dex" "$out/classes.jar" "$out"/classes/site/bancasoma/photolab/*.class
if [[ ! -f "$cache/debug.jks" ]];then
  keytool -genkeypair -alias lab -keyalg RSA -keysize 2048 -dname 'CN=Local Test' -keystore "$cache/debug.jks" -storepass android -keypass android -validity 3650
fi
dest="$PWD/build"
mkdir -p "$dest"
cd "$out"
aapt2 link -I "$android" --manifest AndroidManifest.xml -A assets -o base.apk
for abi in x86_64 arm64-v8a;do
  [[ $target == bench && $abi != x86_64 ]] && continue
  cp -r "jni/$abi" lib/
  cp base.apk app.apk
  (cd dex && zip -q ../app.apk classes.dex)
  zip -qr app.apk "lib/$abi"
  zipalign -f 4 app.apk aligned.apk
  apk="$dest/soma-foto-$target-$abi.apk"
  apksigner sign --ks "$cache/debug.jks" --ks-pass pass:android --out "$apk" aligned.apk
  apksigner verify "$apk"
  aapt dump permissions "$apk"
  ls -lh "$apk"
done
