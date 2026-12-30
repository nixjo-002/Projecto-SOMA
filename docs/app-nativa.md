# App nativa (Android)

Decisión del usuario, 2026-12-15: «Nativas para ambos». La app dejó de envolver la web
para el socio y tendrá pantallas nativas también para la administración, una por una.
La razón es que, con una WebView, la app se sentía como una página web dentro de un marco.

## Regla principal: el teléfono solo dibuja

Todo cálculo de dinero (multas, saldos, lo atrasado, el ahorro, el préstamo, el cierre)
lo hace el servidor, con las mismas funciones puras que usa la web
(`lib/memberFinance.ts`, `lib/memberPanel.ts`, `lib/memberCloseout.ts`). El gateway
`/api/mobile/*` (`frontend/src/lib/mobileGateway.ts`) arma un «modelo de vista» ya
calculado y el teléfono lo muestra tal cual.

Así una APK instalada nunca queda con una fórmula de dinero vieja: cambiar una regla
solo requiere desplegar la web, no publicar otra APK. El teléfono solo da formato
(`mobile/src/member/format.ts`: `$20.00`, «15 de diciembre»).

## Ingreso (desde 0.5.0)

- **Vincular la cuenta** (2026-12-16, `docs/vincular-cuenta.md`): la primera vez se entra
  con cédula, contraseña y un código de WhatsApp. Después, con huella, PIN o contraseña.
  Se pueden vincular varias cuentas en el mismo celular. Lo dibuja
  `mobile/src/components/access/AccessFlow.tsx`; las cuentas viven en `mobile/src/access/`.
- **Bloqueo y sin internet** (2026-12-16, `docs/app-sin-internet.md`):
  - Una cuenta vinculada se bloquea al abrir la app o al volver después de un minuto fuera.
  - Sin internet se entra con la huella o el PIN y se ve la última copia guardada en el
    celular.
  - Los gastos e ingresos anotados sin conexión esperan en «Por enviar» y se mandan solos, con
    `requestId` para no duplicarse.

- Nuevo acceso de diciembre de 2026 (PR #158, `docs/activacion-de-cuentas.md`): la
  primera vez, o después de que la administración la restablece, la contraseña es la cédula.
- El login responde `ACTIVATION_REQUIRED`. La app muestra entonces la pantalla nativa
  **«Crea tu contraseña»** (`CreatePasswordScreen`), con las mismas tres comprobaciones
  que la web (`mobile/src/passwordRules.ts`): al menos 8 caracteres, sin la cédula,
  y las dos iguales.
- Al guardar, llama a `POST /api/mobile/auth/change-password` (el gateway solo deja pasar
  `cedula`, `currentPassword` y `newPassword`) y vuelve a entrar sola con la contraseña nueva.
- Ya no hay WebView de `/activar` ni el enlace «Activa o recupera tu cuenta». El ingreso dice:
  - «¿Primera vez en SOMA? Entra con tu cédula como usuario y como contraseña.»
  - «¿Olvidaste tu contraseña?», que la recupera con un código por WhatsApp dentro de la
    app (desde el 2026-12-16, `docs/vincular-cuenta.md`).

## Socio (desde 0.5.0)

Rutas de expo-router, en `mobile/src/app/socio/`:

| Ruta | Pantalla |
| --- | --- |
| `socio/index` | «Mis grupos»: saludo, «Mis finanzas» (si tiene gestión personal) y sus grupos |
| `socio/finanzas` | «Mis finanzas»: ver y gestionar su dinero personal (ver abajo) |
| `socio/[slug]/index` | Inicio: su cierre del año (si ya está aprobado), el frasco del ahorro con los 12 meses, lo atrasado por concepto con la multa que sube cada día, el próximo pago y el préstamo |
| `socio/[slug]/pagos` | Su año mes a mes (toca un mes para ver qué tiene), «Por pagar» con cada multa explicada y «Pagados» |
| `socio/[slug]/prestamo` | Cada préstamo: cuánto capital devolvió, cuánto le falta y sus cuotas como un camino |
| `socio/[slug]/grupo` | Las reglas del grupo en palabras simples y los socios, con nombre completo |

- **Datos:** todo viene de una sola llamada, `GET /api/mobile/member/groups/:slug`
  (`buildMemberGroupView` en `frontend/src/lib/mobileMemberView.ts`), limitada al socio
  del token (un admin recibe 403). Lee de Nest: `member-view`, sus cargos, sus préstamos,
  `/time` (respeta el reloj simulado) y su cierre aprobado. Las líneas no llevan el cargo
  completo, solo lo que se dibuja.
- **Caché:** `useMemberGroup` guarda la última respuesta en memoria. Al cambiar de pestaña
  los datos aparecen al instante y se refrescan por detrás. Al deslizar hacia abajo se recarga.
  Nada de dinero se guarda en el disco del teléfono.
- **El `slug` en las pestañas:** con `expo-router/js-tabs`, `useLocalSearchParams` dentro
  de una pestaña no trae el `[slug]` del padre. El layout del grupo lo pasa con el contexto
  `MemberGroupSlug`.
- **Sesión:** `SessionProvider` (`mobile/src/sessionContext.tsx`), en `app/_layout.tsx`, la
  comparten el ingreso, el socio y la gestión. Un 401 del gateway cierra la sesión con el
  motivo («Se inició sesión en otro dispositivo…»).
- **Atrás:**
  - En «Mis grupos» (la raíz, porque el ingreso hace `Redirect` a `/socio`) manda la app
    al fondo (`plugins/with-back-to-background.cjs`).
  - Dentro de un grupo vuelve por las pestañas visitadas y luego a «Mis grupos».

### Cambios en desarrollo local · 19 de diciembre de 2026

La rama móvil usa cuatro pestañas principales (Inicio, Grupos, Finanzas y Perfil).
En Grupos, cada tarjeta con permiso para administrar ofrece una acción independiente.
La pestaña Grupo dentro de un ciclo permite desplegar reglas y buscar integrantes.

- En el grupo que adelanta diciembre, el servidor identifica el cargo de enero con
  `part = 1`. El resumen indica el pendiente de todo el período. Pagos mantiene también
  el detalle por vencimiento. El resumen y ese detalle representan los mismos cargos.
- Pagos permite copiar la cuenta de destino configurada y presentar una foto, una imagen
  o un PDF de una página (máximo 5 MB). Android muestra SOMA en Compartir. Tras entrar
  como socio se confirma la cuenta, el grupo y la imagen antes de enviarla. Un PDF se
  convierte a PNG en el dispositivo. Para probar este flujo hace falta la compilación
  Android actualizada, además de Metro.
- `/api/mobile/member/receipts/:groupId` usa la sesión del socio y el ingreso común de
  comprobantes. El identificador reservado `mobile:` conserva socio y grupo para el OCR y
  los reintentos. El teléfono debe estar verificado. Se omite el contexto de mensajes
  de WhatsApp. El historial incluye los 30 envíos más recientes de la app en ese grupo.
  Recibido no significa pagado. El socio puede consultar el estado desde Pagos.
- Préstamo consulta elegibilidad, simula las cuotas en el servidor y permite enviar
  o cancelar solicitudes. Las decisiones se consultan dentro de la app. Esta versión
  no registra dispositivos para notificaciones push.
- La revisión local usa datos de prueba y WhatsApp desactivado. No se ha publicado
  la APK ni se han aplicado migraciones para estos cambios.

Falta en el socio nativo:

- Las sugerencias «camino al 65 %».
- La cuenta adicional (`?cuenta=`).
- El detalle completo del cierre (recibo por bolsa).
- En «Mis finanzas»: configurar y conciliar el interés del banco (se ve, pero se cambia en la web).

Hasta entonces, eso se hace en la web.

### «Mis finanzas» (desde 0.5.0, 2026-12-16)

El socio gestiona su dinero personal desde la app, lo mismo que en `/dashboard/personal`:

- **Encabezado:** «Total bajo gestión» en tres partes (dinero propio, caja de los grupos que
  administra y Fondos de SOMA) con su barra, o «Tu saldo» si no suma grupos. Debajo, el
  saldo personal de los últimos meses en columnas.
- **Resumen** (pestaña inicial, desde el 2026-12-16): «¿Cómo va tu mes?» (entró, salió, lo
  que queda y en qué se fue), Por pagar / Por cobrar, «Requiere atención» con «Ya pagué» y
  «Me devolvió», sus metas, el interés del banco y **«Grupos que administras»**, donde suma
  o quita grupos (`POST groups`, `POST groups/:id/unlink`).
- **Movimientos con grupos vinculados** (desde el 2026-12-16, como la web tras el PR #167): el
  estado de cuenta de **toda la cuenta del banco**. Muestra el saldo al empezar y hoy, lo que
  entró y salió, y cada pago, préstamo o salida de la caja de los grupos con la etiqueta del grupo
  y el saldo de la cuenta que dejó. Debajo de cada pago va su multa al Fondo SOMA, que no mueve el
  saldo. Filtros Todos / Míos / Grupos. Sin grupos vinculados sigue el estado de cuenta propio.
  El Resumen también lista «Últimos movimientos» (de toda la cuenta si hay grupos), y la gráfica
  del encabezado es la del saldo de toda la cuenta.
- **Interés:** el próximo interés, este mes, este año y desde el inicio, los últimos 14 días
  en barras y cada día acreditado. Solo si el backend devuelve el bloque de interés.
- **Fondos de SOMA:** las multas de sus grupos que pasaron al Fondo SOMA
  (`docs/multas-al-fondo-soma.md`), por tipo y por mes, con el saldo que dejó cada una.
  Aparece si tiene grupos o multas.
- **Historial:** el mes con lo que entró y salió, el interés del banco en una sola línea y
  cada día con el saldo con que cerró. Se puede ir a meses anteriores.
- **Planes:** pagos por realizar (también los que se repiten cada semana, mes o año) y gastos
  o ingresos previstos. Desde ahí se marca «Ya pagué» / «Ya lo recibí», se pospone, se edita
  o se quita.
- **Metas:** crear, apartar, sacar, editar y archivar.
- **Me deben:** préstamos que dio y sus abonos.
- Los botones «Gasto» e «Ingreso» del encabezado registran un movimiento.

Cómo funciona:

- **Lectura:** `GET /api/mobile/personal?month=AAAA-MM` devuelve el tablero de
  `/personal-management/me` más `statement_view`, `overview_view` y `soma_fund_view`
  (`frontend/src/lib/mobilePersonalView.ts`). `overview_view` usa las mismas cuentas que
  `Overview.tsx` (también los anchos y altos de las barras) y `soma_fund_view` las de
  `somaFund.ts`. `GET /api/mobile/personal/groups` lista los grupos que puede sumar.
  `account_view` (`buildMobileAccountStatement`) es el estado de cuenta de toda la cuenta, con
  las funciones de `account.ts` de la web; `null` sin grupos vinculados. `statement_view` se arma con las mismas
  funciones de la web (`statementDays`, `recentWithoutInterest`): los días con su saldo de
  cierre (calculado en el backend) y el interés diario resumido. El teléfono no suma dinero.
- **Escrituras:** `POST`/`PUT /api/mobile/personal/...` pasan a
  `/personal-management/me/...` solo si están en la lista cerrada `personalWriteRoute`:
  movimientos, pagos por realizar (crear, confirmar, posponer, quitar), planes (crear,
  editar, cumplir, cancelar), metas (crear, editar, mover, archivar), préstamos (crear,
  abonar, posponer) y grupos que administra (sumar, quitar). Solo para socios (un admin recibe 403), ids como UUID. El cuerpo
  llega tal cual al backend, que lo valida con sus DTO y resuelve `me` con la sesión.
- **Formularios** (`mobile/src/member/finance/`):
  - Envían los mismos cuerpos que `frontend/.../personal/Forms.tsx`.
  - Se abren en hojas que suben desde abajo, con montos grandes.
  - Tienen un calendario propio (`kit.tsx`), así no se suma ninguna dependencia nativa.
  - El abono lleva una clave de idempotencia (`requestId`).
  - Los errores del backend se muestran dentro del formulario.

## Pantalla de arranque

`expo-splash-screen` (app.json) muestra el isotipo claro (`assets/soma-splash.png`) sobre
el verde de la marca. Sin el plugin, Android mostraba la imagen de relleno de Expo: una
cuadrícula gris con círculos sobre blanco, que parecía una «x». `app/_layout.tsx` la
mantiene hasta que la sesión guardada terminó de leerse (o 5 s como máximo).

## Administración (por fases)

Sigue en la WebView autenticada (`AdminWorkspace` + `ManagementView`) mientras cada pantalla
pasa a ser nativa. La lista de grupos ya es nativa (`AdminGroupsHome`). Cada pantalla nativa
nueva sigue la misma regla: el gateway calcula y el teléfono dibuja. La WebView queda como
respaldo para lo que aún no se migró.

**Una sola WebView viva (0.6.1, 2026-12-17).** Antes cada toque en las pestañas de abajo (Miembros,
Caja, Reportes, Configuración) o en un grupo recreaba la WebView: entregar la sesión
(`/api/mobile-session`), recargar la página, el JavaScript y todos los datos del grupo, varios
viajes de 0,25–0,55 s cada uno. Ahora `AdminWorkspace` crea una sola WebView al entrar (escondida
detrás de la lista nativa de grupos, así ya está lista al tocar el primero) y nunca la destruye;
cambiar de pantalla llama a `ManagementView`'s `go(path)`, que inyecta
`window.__somaNavigate(path)`: el puente de `MobileAdminShell` (solo con la cookie
`soma_mobile_shell`, solo rutas de `managementTarget`, `lib/mobileTargets.ts`) hace
`router.replace`, así que el grupo ya cargado solo cambia de pestaña, como en la web, y el
historial no crece (Atrás sigue llevando a la lista). Con una web sin el puente, la página se
carga con `location.assign` usando la cookie que ya tiene. Un toque antes de que la página termine
de cargar queda en espera y se aplica al terminar. Escondida, la página no atiende Atrás ni decide
qué pantalla se ve. La lista nativa de grupos también se dibuja con la última copia. Ojo: Android dispara `onLoadStart` también en cada pushState/replaceState (sin `onLoadEnd`), así que «la página no está lista» se decide solo con `nativeEvent.loading`; con cualquier `onLoadStart` las pestañas se quedaban esperando tras el primer salto (encontrado en la copia local, `docs/copia-local.md`).

**Caja nativa (2026-12-18).** La pestaña Caja de un grupo (en `AdminWorkspace` y en
`socio/administrar/[slug]` del administrador de grupo) ya no es la web: `mobile/src/manage/NativeCash.tsx`
dibuja «Por cobrar hoy» (lo atrasado del grupo con sus multas, cuántos socios están atrasados,
lo abierto del año y cuántos están al día), un buscador (sin acentos, por cualquier palabra del
nombre), filtros Todos / Atrasados / Al día y la lista de socios ordenada por lo atrasado (mayor
primero), luego por el próximo vencimiento y por nombre completo. Tocar un socio abre su detalle
(atrasado hoy, cuánto sube la multa por día, ahorrado, préstamos y cada valor pendiente con su
multa explicada). Todo sale de `GET /api/mobile/manage/groups/:slug/cash` y `.../members/:id`,
calculado por `frontend/src/lib/mobileCashView.ts` con `enrichAll` + `buildDueSummary` (el detalle
es `buildMemberGroupView`): cada número es exactamente el que ese socio ve en su propia app.
Quién puede pedirlo lo decide el backend (`/groups/:id`, `/charges/group/:id` y `/loans/group/:id`
con `@GroupAdmin('read')`). Se dibuja con la última copia y se refresca por detrás, como el socio.

**Registrar pago** abre la hoja nativa de pago individual. Desde Caja se puede elegir un comprobante pendiente del socio, adjuntar una foto nueva o registrar sin comprobante. Desde la revisión se conserva la imagen elegida. La hoja consulta los saldos en línea, calcula en centavos una sugerencia de los cargos vencidos y de hoy y permite distribuir a mano. Para anticipar un pago hay que mostrar los cargos futuros y escribir el importe. Cada abono cubre primero la base y después la multa. La confirmación muestra el saldo estimado antes de registrar.

La pasarela `manage/groups/{slug}/payment/{memberId}` vuelve a consultar al servidor los cargos y datos bancarios. El POST rechaza diferencias de monto, cargos duplicados o de otro socio y cambios de saldo. El registro usa `charges/batch-pay`. La transacción comprueba el socio, la base y la multa bajo bloqueo y verifica que el comprobante vinculado siga pendiente. Las operaciones vinculadas a un comprobante pendiente conservan los avisos del servidor.

**Foto nueva en pago manual.** El administrador puede tomar una foto o escoger una imagen de la galería. El formulario muestra la vista previa antes de confirmar. El administrador verifica e introduce el importe. La foto nueva solo respalda el registro manual y no dispara el procesamiento automático ni un segundo pago. No se admite junto con un comprobante pendiente. En la demostración se puede probar desde Administrar → Probar pago con foto.

La pasarela admite JPG, PNG y WebP de hasta 5 MB y 50 megapíxeles. Ajusta orientación y tamaño y elimina metadatos antes de enviar el JPEG a Nest. El límite de `charges/batch-pay` sigue en 1 MB. El servidor guarda el archivo en `RECEIPTS_STORAGE_PATH/manual` y vincula su ruta en `vouchers.image_url`. Al respaldar la base de datos se debe conservar también ese directorio. La comparación de imágenes normalizadas evita reutilizar la misma foto en dos pagos manuales. Una foto recortada o tomada de nuevo puede tener contenido distinto y requiere revisión del administrador.

La variante local de iOS usa el identificador `site.bancasoma.app.local`. La exportación de Expo para iOS verifica el paquete JavaScript y los recursos. Para comprobar la integración nativa y los permisos se necesita ejecutar una compilación iOS.

**Pagos y ahorro en la aplicación.** Desde Caja, la bandeja de comprobantes y los enlaces
`?tab=pagos&pay=<uuid>&intake=<uuid>`, la aplicación abre `ManualPayment`. El parámetro
`intake` es opcional. Con un comprobante pendiente, incluso sin cuotas abiertas, se puede
guardar el depósito si la configuración del grupo lo permite. El servidor vuelve a consultar
el comprobante, el socio y las reglas del grupo. El ahorro extra recibe el importe completo.
En diciembre el servidor liquida las deudas y guarda el excedente según las reglas del ciclo.

Desde el registro sin comprobante en Caja, el historial muestra los pagos con ahorro entre
las últimas 50 acciones del socio. Deshacer un pago requiere confirmación y una nueva
validación del servidor. El envío de avisos está reservado al administrador de SOMA.
Si falla la consulta de un préstamo pendiente en Caja, se puede repetir en la misma hoja.

**Herramientas de Caja.** El menú nativo consulta los permisos y módulos del grupo. Eventos y
alertas consulta el mes del comprobante en el ciclo del grupo. Cambiar de mes descarta las
respuestas anteriores y deslizar hacia abajo actualiza los eventos. El historial nativo muestra los 300 pagos recientes o todos los recibidos en el mes elegido del ciclo. Permite buscar por socio, origen, banco,
referencia, concepto, mes de recepción o período cubierto. La ficha abre el mismo detalle que
Movimientos, con las multas incluidas en el importe de cada cargo. La anulación utiliza el
flujo de revisión del socio con motivo y validación de la versión del pago. Para pagos sin
reparto completo o sin socio vigente, la app muestra el detalle y bloquea la anulación.
**Aportes y gestión.** La consulta nativa permite alternar mes y ciclo, buscar al socio y
abrir cada cargo con sus multas y el acceso al pago. El agasajo se ve durante su plazo y
se cuenta una sola vez en el año. Las cuotas de gestión distinguen el cobro al socio de
la entrega a la administración.

**Crear cargos.** El administrador de SOMA puede elegir conceptos, meses y socios. La
vista previa usa el plan de la web en el servidor. Al confirmar, la pasarela compara la
configuración, los socios y los cargos previstos antes de delegar la escritura en el
servicio de grupos. El servicio recalcula bajo bloqueo y omite duplicados. La revisión
y la escritura son peticiones distintas. La pasarela no bloquea cambios simultáneos
entre la última comprobación y el inicio de la transacción.

**Administrar cargos.** Desde Aportes y Cuotas de gestión, el administrador de SOMA
puede cambiar el vencimiento de un período o eliminar cargos de varios meses del ciclo.
El alcance es el grupo entero, incluso cuando se ha buscado un socio. La aplicación
muestra una lista de los cargos afectados antes de confirmar.

La API de ajustes bloquea el grupo y los cargos, comprueba el cierre anual y verifica
la revisión de la selección dentro de la transacción. Conserva los cargos con dinero
aplicado o vinculado, los anticipos con vencimiento propio y los cargos con estado
distinto de pendiente. Si cambia la selección, cancela la operación completa.
La configuración de los cargos todavía abre el panel web existente.

**Entregas de gestión.** En Cuotas de gestión → Entregas se consulta el historial,
las reversiones y el saldo de los anticipos por socio. El total excluye las entregas
revertidas. Solo la administración de SOMA recibe el listado de cuentas personales y
puede configurar el corte, ejecutar una entrega o revertirla con motivo. El corte
usa el día real de Ecuador y el importe completo de cada cargo vencido aún sin entregar.
El móvil envía la revisión de la consulta y el servidor verifica de nuevo los cargos
bajo bloqueo antes de ejecutar el corte manual. La programación automática se conserva.
Actualizar primero la API y la pasarela antes de instalar esta versión de la aplicación.

**Actividades del grupo.** En Caja → Herramientas → Actividades del grupo, la ruta
`tool=activity` abre el historial nativo. La consulta conserva cargos sin actividad
asociada, separa multas de abonos y abre Caja con el socio elegido para revisar la
asignación del pago. Archivar mantiene los cargos y cobros. Las ventas externas
pertenecen al detalle de Capital.

La creación usa la hora del servidor en Ecuador. Se genera un cargo por socio
desde el mes siguiente y su vencimiento debe quedar dentro del ciclo. El último
paso calcula importes y origen de la inversión. La pasarela valida de nuevo la
selección y el capital antes de delegar en el servicio de actividades. Esta
comprobación no garantiza exclusión entre dos altas simultáneas desde dispositivos
distintos. La edición conserva los importes originales y solo cambia nombre y unidad.

**Préstamos y cartera.** Las dos entradas de administración abren la pestaña
`prestamos` en React Native. Cartera comparte con la web el cálculo de vencidos,
multas y regularización por socio en `loanPortfolio.ts`. Los intereses anuales se
consultan en Resultados del ciclo. Cuotas agrupa los cargos por socio, contrato,
mes y fecha de vencimiento. La recaudación del mes usa la fecha de Caja y excluye
multas, incluso si el abono se aplicó a otra cuota. El detalle permite revisar
el pago en Caja antes de registrarlo.

Solicitudes reutiliza la aprobación y el ajuste de importes de Caja. Los cambios
de plazo pedidos por socios y las liquidaciones anticipadas usan el servicio de
cambios de préstamo, que recibe centavos. En la creación directa y los cambios
administrativos se revisan los datos del contrato antes de guardar. La pasarela
no mantiene un bloqueo entre la revisión y la escritura. El servicio de préstamos
conserva la validación transaccional de plazos y solapamientos. Las proyecciones
de intereses por socio se consultan en los grupos con bolsas de capital.

**Reportes de grupo.** Tanto el administrador como el socio que gestiona un grupo
abren Resumen, Movimientos y Año en NativeReports. El resumen distingue lo cubierto
por periodo de los cobros realizados en el mes. Movimientos comparte el historial
de Caja y su corte en America/Guayaquil, incluidos anticipos en apertura, ventas,
inversiones y retiros. Resultados, conciliación, simulación de intereses y gestión
de salidas por responsable se abren dentro de la app. El cierre anual usa
la pantalla nativa de cierre en `?tab=reportes&view=closeout`. Reúne el reparto,
los saldos por socio, las entregas y los descuentos del fondo. El cálculo de
intereses sigue en el servidor. Una proyección nunca sustituye al importe aprobado.

**Capital y fondos.** Desde Caja → Herramientas, los grupos con bolsas abren
NativeCapital. El periodo se conserva al volver a Caja. El libro del grupo
proporciona los saldos por fondo y socio, y el detalle de préstamos y actividades
reutiliza LoanFundingDetail. Los retiros admiten entregas parciales hasta el menor
entre saldo libre y pendiente. Solo la administración de SOMA puede cambiar los
ajustes. Un ciclo con cierre aprobado queda en consulta en este panel.

**Miembros.** NativeRoster abre la lista de cada grupo y agrupa las cuentas
adicionales bajo el titular. El resumen, historial, préstamos y pago usan la misma
ficha de Caja. El administrador de SOMA puede incorporar socios, revisar sus cuotas
por periodo, elegir un aval habilitado, gestionar responsables y avisos, editar
perfiles y cambiar permisos. El administrador del grupo puede consultar cuentas y
gestionar suspensiones. Desde la ficha del socio se abre la liquidación nativa.
La revisión permite elegir cargos y fuentes de ahorro. La simulación se revierte
y la confirmación comprueba de nuevo los importes bajo bloqueo. Solo se incluyen
los aportantes elegidos, empezando por el titular. No cambia el estado del socio.

**Configuración del grupo.** NativeSettings carga primero las reglas de aportes
y préstamos del ciclo. Al abrir una opción consulta su versión y presenta las
diferencias antes de guardar. El administrador delegado solo consulta. Las reglas
anuales, las bolsas y el destino de multas usan sus servicios propios. El pago
de gestión reutiliza AdminPayouts. Los tres editores de comunicación también son nativos.
Bienvenida permite consultar el PDF y revisar los mensajes agrupados por teléfono.
Familias usa los controles de la ficha del socio para responsables, avisos y avales.
Recordatorios distingue el horario en edición de la simulación con saldos del día
y reglas guardadas. La vista previa no ejecuta el envío. Las rutas de detalle web
se conservan para versiones anteriores.

**Usuarios y grupos.** El administrador de SOMA abre Usuarios desde la barra inferior.
El directorio consulta cuentas y solicitudes por separado. Permite revisar perfiles,
resolver solicitudes, gestionar acceso individual o en lote y vincular familiares.
Los últimos cuatro dígitos de la cédula ayudan a distinguir homónimos. Los permisos
por grupo se editan desde Miembros y permisos. Los parentescos no asignan avales.

En Grupos se entra a Caja tocando la fila. El menú de tres puntos abre la gestión
del grupo, el código de WhatsApp y la eliminación de grupos sin movimientos.
Crear grupo requiere elegir el año. Los miembros iniciales son opcionales.
La API `manage/directory` solo acepta administradores de SOMA. Comprueba las
versiones de las cuentas antes de ejecutar los cambios y mantiene las reglas
financieras de los servicios existentes.

**Reloj global.** El menú de administración y el acceso `/admin?mobileAction=clock`
abren el mismo panel nativo. Las horas se introducen en UTC−5. La app consulta
el reloj al abrir el panel y al volver al primer plano. El administrador ve
un indicador mientras la simulación está activa. El servidor verifica el desfase
anterior antes de guardar y cambia su reloj solo tras persistir la configuración.
La simulación afecta a las funciones que consultan ese reloj. Las operaciones
siguen siendo efectivas y restaurar la hora real no las deshace.

**Gestión personal.** El listado en `/admin/personal` y la ficha de cada titular
se abren en componentes nativos. Las operaciones de administración usan
`manage/personal/<uuid>` con sesión de administrador, sin consultar la copia
local ni encolar movimientos del socio. La ficha y las hojas de edición
muestran el titular. Se reutilizan las vistas financieras y los formularios
del socio. El panel de interés añade ajustes, proyección, conciliación y
feriados globales. La desactivación conserva el historial. Al reactivar se
actualiza el saldo inicial. Un alta repetida sobre un perfil activo devuelve
un conflicto y conserva el saldo.

**Alcance pendiente.** Queda verificar y retirar el respaldo de `ManagementView.native`.
La vista previa del sitio de un negocio
usa `CatalogPreview.native`. Para retirar `react-native-webview` hay que migrar ambos puntos
de entrada y comprobar la navegación, permisos y operaciones de cada panel.

**Sensación de app, no de sitio (2026-12-18).** Todos los botones de la app usan
`components/Tap.tsx` (el `Pressable` de React Native no da ninguna señal al tocarlo; este se
aclara). La WebView de gestión inyecta `appFeelScript` (`mobile/src/webPanel.ts`) antes de
cargar: sin destello gris al tocar, sin menú de copiar al mantener presionado (sí en los campos),
sin rebote ni brillo al final, sin barras de desplazamiento; y `textZoom={100}`, sin zoom con dos
dedos, fondo papel mientras carga. Ojo al medir: «SOMA local» con Metro en modo desarrollo es
varias veces más lenta que el APK firmado; para medir de verdad usa `copia-metro-rapido`
(`docs/copia-local.md`).

**Comprobantes nativos (2026-12-18).** «Revisar Pagos» del administrador de SOMA
(`/admin/receipt-review`, panel `receipts` de `AdminWorkspace`) es la pantalla nativa
`mobile/src/manage/NativeReceipts.tsx`: arriba cuántos faltan por resolver (sin identificar,
fallos técnicos), luego «Por resolver» y «Resueltos» (los 25 últimos), cada uno con su foto,
monto, banco, socio y grupo. Al tocar uno se abre su ficha con la foto (se amplía al tocarla), lo
que leyó SOMA, la causa y las acciones que el servidor permite: **Registrar pago** (abre la hoja nativa del socio con el comprobante seleccionado), **Reintentar lectura** y
**Descartar** con los mismos motivos que la web, confirmados con `SomaDialog`. Un duplicado o
algo que no es un pago nunca ofrece registrar. El gateway (`manage/receipts`, solo rol `admin`:
un administrador de grupo nunca ve el Revisar Pagos global) arma la vista con
`lib/mobileReceiptsView.ts`, y el desenlace y la causa de cada comprobante salen de
`lib/receiptOutcome.ts`, que también usa la web; la foto pasa por
`manage/receipts/:id/image` solo si es una imagen. La conclusión auditable («Causa verificada»)
y el texto del OCR siguen en la web.

## Probar sin teléfono

Expo web (`npm run web` en `mobile/`, con `EXPO_PUBLIC_API_URL` apuntando a un `next dev`
local) muestra las mismas pantallas. El gateway no manda CORS, así que entre Expo web y
`next dev` hace falta un proxy que lo agregue. Para la 0.5.0 se usó un backend falso con un
socio de prueba, que no está en el repo. En web la sesión no se guarda entre recargas,
porque SecureStore solo existe en el teléfono. Lo nativo (Atrás, teclado, actualización)
solo se prueba en un teléfono.

### Actividad del socio y recordatorios locales

La campana de Inicio reúne los vencimientos y cierres de los grupos de la cuenta. El panel también trae los seis estados más recientes por grupo entre solicitudes de préstamo y comprobantes enviados desde la APK. Cada cambio de estado puede volver a aparecer sin leer. Las lecturas se guardan por cuenta en ese dispositivo. La demostración utiliza datos ficticios y permite probar los filtros sin abrir operaciones reales.

En Android, desde Actividad → Recordatorios, el socio puede activar avisos locales y conceder el permiso de notificaciones. Se toma el próximo vencimiento confirmado de cada grupo y se agrupan las fechas coincidentes. Se programa un aviso hacia las 09:00 de Ecuador continental del día anterior o, si ya pasó esa hora, del mismo día si aún es posible. Android puede retrasarlo. El texto omite nombres e importes.

La programación se renueva al sincronizar el panel y se cancela al desactivar los avisos o desvincular la cuenta. Después de reiniciar el teléfono hay que volver a sincronizar. Si se paga desde otro dispositivo, el recordatorio anterior puede seguir activo hasta entonces. Los cambios de préstamos y comprobantes se consultan al actualizar el panel. No se envían notificaciones push remotas.

### Pendientes de administración en Caja

Grupo → Administrar abre Caja. En la administración general se llega a la misma bandeja desde la Caja del grupo. La APK consulta `manage/groups/{slug}/pending` con la sesión activa al entrar y al deslizar para actualizar. La lista de pendientes no se guarda en disco. Si falla una de las dos consultas se ofrece reintentar.

El contador suma comprobantes y solicitudes. Los comprobantes se agrupan por socio. La hoja nativa permite recorrer las imágenes, pedir el registro con el reparto automático del servidor o descartar con motivo. Un resultado sin aplicación conserva el pendiente. Si falta un monto confirmado, el administrador debe comprobar la imagen e introducir el monto en la hoja nativa de asignación manual.

La revisión nativa de solicitudes muestra la liquidez, el motivo, la tasa vigente, las cuotas y el total. Permite aprobar los términos originales o rechazar con motivo. Desde «Modificar condiciones» se puede ajustar el monto y el plazo y escribir una nota opcional. El importe mínimo es de un dólar. La app limita la propuesta a la liquidez disponible, el máximo configurado y los meses restantes del ciclo del grupo. La simulación consulta el reloj de Ecuador y reutiliza el calendario financiero de la web. Muestra la solicitud original, la propuesta, el total de intereses, las cuotas y el saldo de caja estimado. Volver a editar conserva los valores. La simulación no guarda cambios. Antes de aprobar se vuelven a consultar la solicitud, la liquidez, la tasa y el primer período. Para cambios de condiciones también se verifica el total simulado y se envían a Nest solo el monto, el plazo y la nota. Nest valida los permisos y ejecuta las operaciones financieras. La comprobación de liquidez de la pasarela es orientativa y no reserva fondos.

La demostración permite confirmar acciones ficticias. Solo cambia la bandeja temporal, sin modificar los reportes de ejemplo ni enviar peticiones de escritura. Se restablece al salir de Administrar y volver a entrar.
