#!/usr/bin/env bash
# Ejecutar un servicio de la copia desde el worktree actual. Ver docs/copia-local.md.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  backend)
    config="$HOME/.config/soma/copia.env"
    [[ -r "$config" ]] || { echo "Falta $config. Ver docs/copia-local.md" >&2; exit 1; }
    # shellcheck source=/dev/null
    source "$config"
    : "${JWT_SECRET:?}" "${ADMIN_USERNAME:?}" "${ADMIN_PASSWORD_HASH:?}"
    export JWT_SECRET ADMIN_USERNAME ADMIN_PASSWORD_HASH
    export DB_HOST=127.0.0.1 DB_PORT=5433 DB_USER=soma DB_PASSWORD=local DB_NAME=soma_local PORT=3011
    export DATABASE_URL=postgres://soma:local@127.0.0.1:5433/soma_local
    export EVOLUTION_API_URL=http://127.0.0.1:9 ADMIN_WHATSAPP_PHONE=0900000000 SOMA_FCM_PROJECT=""
    export RECEIPTS_STORAGE_PATH="$HOME/.local/opt/soma-local/receipts"
    mkdir -p -m 700 "$RECEIPTS_STORAGE_PATH"
    exec npm --prefix backend run start:dev
    ;;
  web)
    export BACKEND_URL=http://127.0.0.1:3011 SESSION_COOKIE_SECURE=false
    exec npm --prefix frontend run dev -- -p 3010 -H 127.0.0.1
    ;;
  metro)
    adb="${ANDROID_HOME:-$HOME/.local/opt/android-sdk}/platform-tools/adb"
    "$adb" reverse tcp:3010 tcp:3010
    "$adb" reverse tcp:8081 tcp:8081
    cd mobile
    export SOMA_VARIANT=local EXPO_PUBLIC_API_URL=http://localhost:3010
    exec ./node_modules/.bin/expo start --localhost --port 8081 --clear
    ;;
  *) echo "Uso: $0 backend|web|metro" >&2; exit 1 ;;
esac
