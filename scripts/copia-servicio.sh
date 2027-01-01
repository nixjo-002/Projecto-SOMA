#!/usr/bin/env bash
# El Redmi usa la API y la web privadas de la misma copia. Metro es opcional.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  backend|web) exec scripts/copia-local.sh iniciar ;;
  telefono|metro)
    scripts/copia-local.sh iniciar
    adb="${ANDROID_HOME:-$HOME/.local/opt/android-sdk}/platform-tools/adb"
    "$adb" reverse tcp:3010 tcp:3010
    if [[ "$1" == telefono ]]; then
      exec "$adb" shell am start -W -n site.bancasoma.app.local/.MainActivity
    fi
    "$adb" reverse tcp:8081 tcp:8081
    cd mobile
    export SOMA_VARIANT=local EXPO_PUBLIC_API_URL=http://localhost:3010
    exec ./node_modules/.bin/expo start --localhost --port 8081 --clear
    ;;
  *) echo "Uso: $0 telefono|backend|web|metro" >&2; exit 1 ;;
esac
