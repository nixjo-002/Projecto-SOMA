# SOMA local en el Redmi y el emulador

**Decisión del 1 de enero de 2027.** En esta PC hay una sola base para SOMA local.
Todas las ramas y worktrees usan `soma_local` por el socket Unix privado de PostgreSQL 15
en `5434`. La copia antigua de `5433` se eliminó. No volver a crearla ni usarla como alternativa.

## Conectar el teléfono

Desde la raíz del worktree, con el Redmi conectado por USB y la depuración autorizada, ejecuta

```bash
scripts/copia-servicio.sh telefono
```

El comando inicia los servicios que falten, verifica la copia, configura
`adb reverse tcp:3010 tcp:3010` y abre `site.bancasoma.app.local`. Si hay varios
dispositivos, selecciona el Redmi con `ANDROID_SERIAL` antes de ejecutar el comando.
Después de reconectar el cable repite el comando. La APK local con JavaScript incluido
funciona sin Metro. La APK de producción usa otro paquete.

| Tarea | Comando desde la raíz |
|---|---|
| Verificar la copia y los servicios sin iniciarlos | `scripts/copia-local.sh verificar` |
| Arrancar la base, API y web sin abrir el teléfono | `scripts/copia-local.sh iniciar` |
| Arrancar y comprobar solo la base existente | `scripts/copia-local.sh db` |
| Consultar un código de vinculación solicitado por el titular | `scripts/copia-local.sh codigo` |
| Detener los servicios compartidos cuando nadie los use | `scripts/copia-local.sh stop` |

## Identificar la copia correcta

Las rutas privadas de la tabla son relativas a `~/.local/state/soma/produccion-local/`.
Es una copia de trabajo en esta PC. No se sincroniza automáticamente con el VPS.

| Componente | Configuración |
|---|---|
| PostgreSQL | `soma-copia-db`, datos en `data/`, usuario `soma`, base `soma_local` |
| Conexión | `DB_HOST=$HOME/.local/state/soma/produccion-local/socket`, `DB_PORT=5434`. El servidor escucha por socket Unix, sin TCP |
| API | `soma-copia-api`, `build/backend`, `http://127.0.0.1:3011/health` |
| Web | `soma-copia-web`, `build/frontend`, `http://127.0.0.1:3010/login` |
| Aplicación | `http://localhost:3010` por USB. Metro en 8081 solo para desarrollo |

Que la web responda o que la base se llame `soma_local` no basta. El verificador
comprueba el perfil de la API, la conexión por socket, el directorio de PostgreSQL,
el titular activo y su custodia en `personal_soma_custody`. Consulta la base en una
transacción de solo lectura. También se comprueban las unidades de systemd,
sus directorios y los perfiles de aislamiento de la web y la API. Los recuentos de usuarios, grupos y movimientos pueden variar.

## Si no aparece el fondo o falla el acceso

1. Ejecuta `scripts/copia-local.sh verificar`. Si falla, detente. Revisa
   `systemctl --user status soma-copia-{db,api,web}` y el perfil privado de esta PC.
   Evita iniciar otro servidor en 3010 o 3011.
2. Comprueba que `api.cjs` carga `SOMA_FUND_OWNER_USER_ID` desde `fund-owner` y
   conserva la configuración privada de autenticación. Nunca imprimas identificadores,
   claves, teléfonos ni códigos en informes o registros compartidos.
3. Comprueba en el perfil titular **Mis finanzas → Fondos de SOMA**.
   El permiso depende del titular del perfil. Ser administrador no lo concede.
4. Ante un 403, comprueba primero la base y la cuenta. Conserva las vinculaciones,
   la instalación y el almacenamiento del teléfono. Evita borrar datos, reinstalar o
   pedir otra vinculación como primer intento. Si el usuario solicita un código nuevo
   desde la app, `codigo` busca una única solicitud activa y comprueba el código de la
   cola local. Si no puede confirmarlo, no reutilices mensajes anteriores.

## Protección de la base y del entorno

- Los comandos de arranque no inicializan PostgreSQL, no migran y no descargan datos.
  `reset` y `real` están deshabilitados. No ejecutes los antiguos importadores,
  `load-prod-copy.cjs`, semillas ni restauraciones para conectar el móvil.
- Si falta el directorio privado, el socket o el perfil, recupera la configuración
  de esta PC antes de continuar. Un clon de Git o una copia de `Vital/` por sí solos
  no contienen este entorno. Conserva cualquier respaldo de datos personales en privado.
- Usa el aislamiento de red de `isolate` y `guard.cjs`. El perfil local mantiene
  Evolution desactivado y las tareas programadas suspendidas. No conectes el móvil
  a servicios de mensajería reales ni cargues credenciales de producción en el worktree.
- Las pruebas E2E y las semillas necesitan una base desechable independiente con
  datos sintéticos. Verifica que `TEST_DATABASE_URL`, `DATABASE_URL` y `DB_*` apuntan
  al mismo destino de pruebas, fuera de la copia del Redmi. No uses sus puertos de servicio.
- El backend y la web usan las compilaciones privadas de `build/`. Cambiar de rama
  no reemplaza esas compilaciones. Para probar cambios de servidor, prepara la versión
  local correspondiente y conserva el perfil privado, el socket y los datos.
  El arranque web habitual de 3000/3001 es independiente.

## Desarrollo con Metro

Para una instalación de desarrollo usa Node 22 y `npm ci --prefix mobile` en el worktree.
Ejecuta `scripts/copia-servicio.sh metro`. Carga el JavaScript de ese worktree,
conecta 3010 y 8081 por USB y define `SOMA_VARIANT=local`. Conserva el modo de desarrollo
con HTTP local. El perfil `--no-dev --minify` exige HTTPS en `mobile/src/api.ts`.

### Compilar la variante de desarrollo en un emulador aparte

Usa el emulador `SOMA_Pixel7` y comprueba el dispositivo seleccionado antes de instalar.
No sustituyas la APK del Redmi para iniciar una sesión habitual.

Desde la raíz, con el emulador encendido y Metro activo, en otra terminal con Node 22,
configura el entorno y entra en el proyecto móvil.

```bash
export JAVA_HOME=~/.local/opt/jdk21 ANDROID_HOME=~/.local/opt/android-sdk
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
cd mobile
```

La primera vez (o tras cambiar algo nativo) se compila e instala «SOMA local» desde `mobile/`:

```bash
SOMA_VARIANT=local EXPO_PUBLIC_API_URL=http://localhost:3010 npx expo prebuild --platform android --clean --no-install
SOMA_VARIANT=local EXPO_PUBLIC_API_URL=http://localhost:3010 npx expo run:android --no-bundler --variant debug
```

Los cambios de JavaScript se ven al instante sin recompilar; para reabrir la app contra Metro:
`adb shell am start -a android.intent.action.VIEW -d "soma-local://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081" site.bancasoma.app.local`.

El WebView de una compilación debug se puede inspeccionar: `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`
y Chrome DevTools Protocol en `localhost:9333/json`.
