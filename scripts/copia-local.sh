#!/usr/bin/env bash
# SOMA local del Redmi. Nunca inicializar, restaurar ni migrar al arrancar.
set -euo pipefail
umask 077
base="$HOME/.local/state/soma/produccion-local"
bin="$HOME/.local/opt/soma-local/node_modules/@embedded-postgres/linux-x64/native/bin"
scripts="$(cd "$(dirname "$0")" && pwd)"

fail() { echo "$1. Consulta docs/copia-local.md" >&2; exit 1; }

check_database() {
  [[ -S "$base/socket/.s.PGSQL.5434" ]] || fail "Falta el socket privado de SOMA local"
  (cd "$base/build/backend" && /usr/bin/node -r "$base/api.cjs" "$scripts/verificar-copia.cjs" "${1:-verificar}")
}

launch() {
  local unit="soma-copia-$1" dir="$2"
  shift 2
  if ! systemctl --user is-active --quiet "$unit"; then
    systemd-run --user --collect --unit="$unit" --working-directory="$dir" \
      --property=UMask=0077 --property=StandardOutput=null \
      --property="StandardError=append:$base/$unit.err" "$@"
  fi
}

start_database() {
  [[ -f "$base/data/PG_VERSION" ]] || fail "Falta la base del Redmi"
  if [[ ! -S "$base/socket/.s.PGSQL.5434" ]]; then
    launch db "$base" "$bin/postgres" -D "$base/data"
    for _ in {1..40}; do
      [[ -S "$base/socket/.s.PGSQL.5434" ]] && break
      sleep .25
    done
  fi
  check_database
}

check_service() {
  local unit="soma-copia-$1" dir="$base/build/$2" url="$3"
  systemctl --user is-active --quiet "$unit" || fail "$unit inactivo"
  [[ "$(systemctl --user show "$unit" -p WorkingDirectory --value)" == "$dir" ]] ||
    fail "Directorio inesperado para $unit"
  local command
  command="$(systemctl --user show "$unit" -p ExecStart --value)"
  [[ "$command" == *"$base/isolate "* && "$command" == *"$base/$4 "* ]] ||
    fail "Perfil privado incorrecto para $unit"
  curl --noproxy '*' --max-time 4 --retry 8 --retry-connrefused --retry-delay 1 -fsS "$url" >/dev/null
}

case "${1:-}" in
  db) start_database ;;
  verificar|iniciar)
    if [[ "$1" == iniciar ]]; then
      start_database
      launch api "$base/build/backend" "$base/isolate" 0 /usr/bin/node -r "$base/api.cjs" dist/main.js
      launch web "$base/build/frontend" "$base/isolate" 3011 /usr/bin/env \
        SOMA_LOCAL_CATALOG=1 BACKEND_URL=http://127.0.0.1:3011 SESSION_COOKIE_SECURE=false NEXT_TELEMETRY_DISABLED=1 \
        /usr/bin/node -r "$base/guard.cjs" node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3010
    else
      check_database
    fi
    check_service api backend http://127.0.0.1:3011/health api.cjs
    check_service web frontend http://127.0.0.1:3010/login guard.cjs
    echo "API 3011 y web 3010 disponibles"
    ;;
  codigo) check_database codigo ;;
  stop) systemctl --user stop soma-copia-web soma-copia-api soma-copia-db ;;
  reset|real) fail "Operación deshabilitada para proteger la copia del Redmi" ;;
  *) echo "Uso: $0 iniciar|verificar|db|codigo|stop" >&2; exit 1 ;;
esac
