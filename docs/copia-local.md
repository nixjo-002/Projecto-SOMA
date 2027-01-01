# Copia local para trabajar la app

Decisión del usuario (2026-12-17): la app se sigue trabajando en la PC y se publica cuando haya
una versión grande. Para probarla sin tocar producción hay una copia completa de SOMA en la PC:
base de datos, backend y web locales con datos de prueba, y la app «SOMA local» en el emulador.
Nada de esto sale de la PC ni manda WhatsApp.

## Piezas

| Pieza | Dónde | Puerto |
|---|---|---|
| Postgres 15 portátil (`@embedded-postgres/linux-x64`, sin root ni Docker) | `~/.local/opt/soma-local` (datos en `data/`, registro en `postgres.log`) | 5433, solo 127.0.0.1 |
| Backend (`start:dev`, base `soma_local`, WhatsApp apuntando a un puerto muerto) | `copia-servicio.sh backend` | 3011 |
| Web (`next dev`, `BACKEND_URL` al backend local, cookie sin `Secure`) | `copia-servicio.sh web` | 3010 |
| Metro (código de la app en vivo, `SOMA_VARIANT=local`, `EXPO_PUBLIC_API_URL=http://localhost:3010`) | `copia-servicio.sh metro` | 8081 |
| App «SOMA local» (`site.bancasoma.app.local`, compilación debug) | emulador `SOMA_Pixel7` | — |

## Arranque desde cualquier worktree

Comprueba la rama con `git status -sb` y la base con `git fetch origin dev` y
`git rev-list --left-right --count HEAD...origin/dev`. Cada worktree tiene sus propias
dependencias. Instala con `npm ci` en la raíz, `backend/` y `frontend/` con Node 24,
y en `mobile/` con Node 22. El Postgres portátil y sus datos son compartidos por la PC.
Usa un solo worktree a la vez en estos puertos.

El lanzador lee `~/.config/soma/copia.env` en Bash. En otra PC, crea el archivo con
permisos 600 en un directorio privado. Define `JWT_SECRET` exclusivo para pruebas,
`ADMIN_USERNAME` y `ADMIN_PASSWORD_HASH` (bcrypt entre comillas simples para conservar
los signos de dólar). Usa credenciales de prueba para una base ficticia. El archivo
debe ser de confianza porque Bash ejecuta su contenido. No cargues variables de
producción en la terminal ni en los archivos .env de este entorno.

Desde la raíz, inicia la base existente y el emulador. Espera a que Android arranque.
Si hay varios dispositivos, fija `ANDROID_SERIAL` para elegir el destino.

```bash
scripts/copia-local.sh db
~/.local/opt/android-sdk/emulator/emulator -avd SOMA_Pixel7 -gpu host -no-boot-anim &
```

En terminales separadas, desde la misma raíz, ejecuta cada servicio.

```bash
scripts/copia-servicio.sh backend  # Node 24
scripts/copia-servicio.sh web      # Node 24
scripts/copia-servicio.sh metro    # Node 22
```

Comprueba `http://127.0.0.1:3011/health` y `http://127.0.0.1:3010/login`.
El backend de desarrollo escucha en todas las interfaces. Usa una red de confianza
y restringe el acceso al puerto 3011. El lanzador bloquea Evolution y el envío remoto
por Firebase. Los comprobantes locales se guardan en `~/.local/opt/soma-local/receipts`.
Si existe un `.claude/launch.json` privado, sus perfiles `copia-*` pueden invocar
los mismos comandos. Para detener, cierra los servicios y usa `scripts/copia-local.sh stop`
cuando ninguna otra sesión use la base.

Los puertos 3000/3001 quedan libres para el desarrollo web habitual. Metro ejecuta
`adb reverse` para 3010 y 8081. Usa `localhost` también en la compilación de desarrollo.
Con HTTP local conserva el modo de desarrollo. `mobile/src/api.ts` exige HTTPS cuando
`__DEV__` es falso, incluido el antiguo perfil `--no-dev --minify`.

«SOMA local» es otro paquete y otro esquema de enlaces, `soma-local://` (`mobile/app.config.ts` cambia nombre, paquete y esquema solo con
`SOMA_VARIANT=local`), así convive con la app de producción instalada en el emulador sin
reemplazarla ni borrar sus cuentas vinculadas. La APK de producción se niega a compilarse con
`SOMA_VARIANT` y regenera `android/` desde cero (`prebuild --clean`).

## Cuentas de prueba

Con los datos inventados (`reset`), la contraseña de los socios es `prueba2026`. Con la copia real (`real`)
las cuentas y contraseñas son las de producción (ver «Copia real»).

- Administrador según las credenciales de `~/.config/soma/copia.env`, incluso tras `reset`.
- Socios (cédula): `1700000001` Pérez Mora - Ana Lucía (al día, con finanzas personales),
  `1700000002` Alberto (préstamo de $400 al día), `1700000003` Carla, `1700000004` Diego
  (atrasado desde septiembre), `1700000005` Elena (préstamo de $150 sin pagar),
  `1700000006` Fabián (atrasado desde julio, sin agasajo).
- Grupos: «Caja de prueba 2026» (cuota $20 el 15, gestión $0,50, agasajo $60, sin cuota en
  diciembre) y «Caja de prueba 2027» (bolsas de capital, con los valores de enero).

Los teléfonos son ficticios (`0900000001`…`6`, el administrador `0900000000` vía `ADMIN_WHATSAPP_PHONE`)
y WhatsApp apunta a un puerto muerto: nada sale de la PC. Vincular una cuenta pide un código; queda
en la cola local. Consulta el último código con `scripts/copia-local.sh codigo`.
Evita compartir la salida.

## Instalación en Android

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

## Sustitución de datos

**Tanto `reset` como `real` eliminan y recrean la base local compartida.** No forman
parte del arranque. Antes de usarlos, confirma que se puede perder la copia actual.
`reset` genera datos inventados. Para pruebas anonimizadas consulta
[el entorno de pruebas](entorno-de-pruebas.md).

## Copia real (datos de producción)

Decisión del usuario (2026-12-17): para probar bien, la copia local puede tener los datos reales de
producción **tal cual**, nombres, cédulas y teléfonos incluidos (se le ofreció la versión anonimizada
de `scripts/staging-refresh.sh` y eligió esta). `scripts/copia-local.sh real`:

- Lee producción con `pg_dump` por SSH (solo lectura) y lo guarda en un archivo temporal `600`
  fuera del repo que se borra al terminar. Postgres de producción es 15, igual que el local.
- `backend/scripts/load-prod-copy.cjs` lo carga **idéntico**: mismas cuentas, mismas contraseñas
  (aclaración del usuario: «exactamente los mismos datos»). Solo marca como no enviables las
  entregas de WhatsApp pendientes y las confirmaciones de comprobantes. Producción no cambia.
- El acceso del administrador depende del usuario y hash configurados en el archivo privado
  de la PC. Cada socio usa su cédula y su contraseña. Para vincular, el código queda en la
  cola local y se consulta con `scripts/copia-local.sh codigo`. Mantén Evolution desactivado.
- Los datos personales de todos los socios quedan en `~/.local/opt/soma-local/data` de esta PC: no
  se copian a otro lado ni al repo. `reset` vuelve a los datos de prueba inventados.

La primera carga (17/12/2026): 38 usuarios, 2 grupos, 1652 cargos, 253 comprobantes, 91 migraciones;
el control del libro dio `ok: true` y la app mostró los grupos reales.

## Datos de prueba

`backend/scripts/seed-local-app.ts` (lo corre `copia-local.sh reset`): usa los servicios reales de
SOMA (pagos con `processBatchPayment`, préstamos con `createLoan`), se niega a correr fuera de una
base local vacía y no pone teléfonos. Tras cargar, `GET /charges/integrity-check` da `ok: true`.

## Lo que ya encontró

- Una cuenta vinculada en «SOMA local» guarda su usuario: al pasar de los datos de prueba a la copia
  real, la del administrador seguía mandando `admin.prueba` y rechazaba la contraseña real. Se
  arregla borrando los datos de esa app (`adb shell pm clear site.bancasoma.app.local`, no toca la
  app de producción) y vinculando de nuevo.

- Tras `reset` o `real` hay que **reiniciar `copia-backend`**: la base se recrea con `DROP … WITH
  (FORCE)`, el backend pierde su conexión y se cae. La app sigue mostrando la última copia con
  «No se pudieron cargar tus grupos»; al reiniciar, pide volver a entrar (las sesiones vivían en la
  base anterior). No es un error de la app.

- 2026-12-17, 0.6.1 sin publicar: en la gestión, tras el primer salto de pantalla las pestañas
  dejaban de responder. Android avisa `onLoadStart` en cada cambio de URL dentro de la página
  (pushState, el propio `__somaNavigate`) sin un `onLoadEnd` después, y el panel quedaba «cargando»
  para siempre. Ahora solo una carga real (`nativeEvent.loading`) lo marca así
  (`ManagementView.native.tsx`). Probado en la copia: Caja, Reportes, Configuración y Miembros
  cambian sin recargar y la sesión se entrega una sola vez por apertura.
