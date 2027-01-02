# Avisos en Android

La campana de Inicio reúne los avisos de grupos, servicios, Finanzas personales, Mi negocio y seguridad según el acceso de la cuenta. Al abrir la bandeja se actualizan los datos de finanzas y negocio. Marcar un aviso como leído actualiza el contador del módulo en el mismo teléfono y deja la tarea pendiente hasta que se resuelva.

Historial conserva hasta 120 entradas por cuenta en el dispositivo, con la fecha en que se detectaron. Los avisos activos se muestran en Todos. El historial y las lecturas no se sincronizan entre teléfonos. Seguridad muestra vinculaciones, desvinculaciones y bloqueos por intentos de PIN dentro de la aplicación.

Al entrar, SOMA prepara los canales y solicita una vez el permiso de Android si hace falta y el sistema lo permite. Los avisos de grupos, finanzas, negocio y administración y los calendarios de vencimiento vienen activos para las cuentas sin preferencias. Desde Inicio → campana → Ajustes se puede silenciar cada categoría. Si Android bloquea los avisos, allí aparece un acceso a los ajustes del sistema.

Las preferencias guardadas por categoría se conservan. En versiones anteriores apagar un calendario o el trabajo en segundo plano borraba su preferencia. Al actualizar esas cuentas reciben el valor predeterminado porque no se pueden distinguir de una cuenta nueva. Desde esta versión se guarda el apagado explícito.

El silencio está desactivado inicialmente. Los horarios de 22:00 a 07:00 y de 20:00 a 08:00 usan la hora del teléfono y silencian los avisos locales inmediatos al usar SOMA. La bandeja sigue recibiendo novedades. Los recordatorios programados y los envíos remotos mantienen su propia configuración.

## Copia local

Sin configuración de Firebase, el teléfono compara la última actividad de cada grupo al sincronizar el panel. Al activar una categoría se toma el historial como punto de partida. El panel conserva los seis eventos más recientes de cada grupo, por lo que pueden faltar novedades si hay mucha actividad entre dos consultas.

En Inicio → campana → Ajustes, «Con SOMA cerrada» controla las consultas periódicas del socio en Android. Se guarda por cuenta y viene activo. Requiere permiso de notificaciones, sesión vigente y conexión al servidor. En el Redmi con la copia local hay que mantener accesible el puerto 3010 por USB. Android decide cuándo ejecutar el trabajo, con un intervalo mínimo solicitado de 30 minutos. El ahorro de batería o el cierre forzado pueden impedir la entrega.

La tarea comparte con las pantallas la detección de pagos, decisiones de préstamos y novedades de Finanzas personales y Mi negocio. Solo consulta los módulos habilitados con categorías seleccionadas. Cuando corresponde, consulta el catálogo y vuelve a descargar el módulo completo. Conviene medir el consumo en negocios grandes. Si se habilita el envío remoto de grupos desde el servidor, omite esa consulta para evitar duplicados. Los avisos periódicos respetan el silencio nocturno. Los recordatorios de vencimiento ya programados funcionan por separado.

## Prueba local desde Firebase Console

Para probar la recepción de Android, generar la variante local con `SOMA_LOCAL_GOOGLE_SERVICES` y dejar `SOMA_LOCAL_GROUP_PUSH` sin definir. La APK registra la instalación en Firebase y mantiene las consultas de grupos contra el servidor local. Al enviar un mensaje de prueba a un único dispositivo desde la consola, utilizar únicamente un texto de prueba sin datos personales. Nunca subir tokens, claves ni el JSON al repositorio.

Solo definir `SOMA_LOCAL_GROUP_PUSH=1` al compilar cuando el servidor de pruebas tenga un emisor operativo y acceso autorizado a FCM. La copia aislada de datos reales no tiene salida a Internet. Para probar el envío automático usar otra instancia con datos ficticios. La variante de producción mantiene su configuración independiente.

## Entorno con entrega remota

1. Aplicar la migración 1798333600000_mobile-notices en el entorno de destino. Los disparadores solo encolan eventos futuros para cuentas inscritas.
2. Configurar en el servidor SOMA_FCM_PROJECT y GOOGLE_APPLICATION_CREDENTIALS con una identidad autorizada para enviar por FCM HTTP v1. El archivo privado debe quedar fuera del repositorio y del paquete móvil.
3. Para producción, `npm run build:play` y `npm run build:android` buscan el cliente de `site.bancasoma.app` en `~/.config/soma/firebase-prod/google-services.json`. Para otra ubicación usar la ruta absoluta en `SOMA_GOOGLE_SERVICES`. Los comandos verifican también el cliente y `extra.groupPush` dentro del AAB o APK antes de copiarlo a la carpeta de entrega. En EAS definir explícitamente el archivo. Para `site.bancasoma.app.local` usar exclusivamente `SOMA_LOCAL_GOOGLE_SERVICES` con el proyecto de pruebas. Regenerar la parte nativa y compilar.
4. Validar con una cuenta de pruebas en un entorno autorizado. Comprobar el permiso del sistema, la llegada en primer y segundo plano y con la app cerrada. Abrir el aviso, verificar el grupo y la sección, desactivar la categoría y repetir. Cambiar de sesión y verificar que el dispositivo anterior no recibe nuevos envíos.

La cola agrupa por socio, operación y estado. Cada 15 segundos el servidor comprueba la sesión, la pertenencia al grupo y la vigencia del evento. El texto público omite nombres e importes. El toque se resuelve contra los grupos de la cuenta abierta. La entrega depende de Android y la conexión. El servidor reintenta hasta seis veces y descarta las entradas con más de 24 horas al procesar la cola.

## Campana de administración de SOMA

La sesión de administrador consulta una bandeja global de solo lectura al abrirla, al volver a primer plano y cada minuto mientras el panel está activo. No se consulta en segundo plano. Cada fila cuenta como una novedad, aunque represente varios movimientos. Marcarla como leída solo cambia el estado en ese teléfono.

- Comprobantes muestra los casos abiertos con diagnóstico o procesamiento entre los 100 ingresos recientes. Al entrar se intenta abrir el más antiguo de esos pendientes, previa actualización de la lista.
- Préstamos muestra las solicitudes pendientes por grupo con préstamos habilitados. Al entrar se abre la primera por fecha.
- Servicios reúne comprobantes de altas y renovaciones pendientes de revisión.
- Caja agrupa comprobantes registrados y entradas o salidas de liquidez creadas en las últimas 24 horas dentro del ciclo del grupo. Abre el historial del ciclo, que puede incluir otros movimientos.

En Avisos del teléfono se puede silenciar cada categoría. La primera consulta crea la referencia para detectar novedades sin generar una notificación del sistema por el historial. La bandeja sigue disponible aunque se desactiven los avisos de Android.

## Campanas de Mi negocio y Finanzas personales

Cada módulo muestra sus pendientes al actualizar sus datos. La campana cuenta categorías con novedades y cada fila muestra la cantidad de casos. Tocar una fila marca esa categoría como leída en ese teléfono y abre la sección correspondiente. El pendiente sigue visible hasta que se resuelve.

En Mi negocio las entregas y los saldos se agrupan por venta. La bandeja web incluye las solicitudes abiertas agrupadas por carrito. Las cuentas de proveedores aparecen al vencer, los lotes desde el día anterior al vencimiento y los insumos cuando quedan por debajo del mínimo configurado. Las categorías de web, inventario y Caja dependen de la disponibilidad de esas funciones.

En Finanzas personales los avisos separan ingresos, pagos y préstamos por cobrar. La agenda se abre filtrada y permite volver a ver todos los movimientos previstos. Los recordatorios aplazados dependen del estado que envía el servidor.

Los interruptores de Android son opcionales y se guardan por cuenta y negocio en el dispositivo. La primera sincronización establece el historial sin enviar avisos. Las siguientes pueden emitir un aviso agrupado al detectar pendientes nuevos en las categorías elegidas.

## Detalles y privacidad

El texto visible en Android distingue un pago, un comprobante y la decisión sobre un préstamo. En Mi negocio, Finanzas y Administración muestra la categoría. Los nombres de personas, importes y desgloses se consultan con sesión iniciada. Si Android retrasa la alarma, la fecha de vencimiento se compara con el día de entrega en Ecuador continental.

En el panel del socio cada pago muestra solo las asignaciones de esa cuenta en ese grupo. Se separa la multa incluida en una asignación antes de sumar los conceptos. Las solicitudes aprobadas muestran el importe y el plazo aprobados y la primera cuota si consta en el calendario. Al tocar un movimiento reciente de la cuenta propia, Pagos o Préstamos recupera el detalle desde el panel de esa cuenta. Si el evento salió de los seis más recientes, se abre la sección sin atribuirle otro movimiento. Los avisos de cuentas a cargo conservan su selector de cuenta.

En Administración cada fila agrupa una categoría. Muestra el primer pendiente que se va a revisar. En Caja se indica el último movimiento, cuyo importe corresponde únicamente a ese movimiento. En Mi negocio, si se agrupan varias solicitudes web, los datos corresponden a la última solicitud y el contador representa los carritos abiertos.

## Identidad visual de Android

La barra usa una adaptación monocroma del símbolo de SOMA con mayor separación entre los trazos. En la bandeja se muestra el icono de la aplicación en verde y dorado. Las alarmas de vencimiento añaden un reloj. Android adapta el tamaño y la visibilidad de la imagen según el dispositivo, el agrupamiento y el bloqueo de pantalla. Los recursos están incluidos en la APK.

Para regenerar los PNG desde los originales, ejecutar desde la raíz del repositorio.

```sh
for name in account calendar; do
  rsvg-convert "mobile/assets/notifications/$name.svg" -o "mobile/modules/soma-updater/android/src/main/res/drawable-nodpi/soma_notice_$name.png"
done
```

El emisor de SOMA usa mensajes de datos FCM con título, texto, canal y etiqueta. Expo en Android presenta estos mensajes con la imagen incluida en la APK. Probar este comportamiento al actualizar Expo. Los mensajes enviados con el editor de Firebase Console pueden usar la plantilla del sistema sin imagen grande. Mantener aislada la API conectada a la copia de datos reales.

## Cortesías mensuales

En Servicios → Clientes se puede activar la renovación al conceder una cortesía de período completo o mientras siga vigente. El interruptor empieza apagado. Las pruebas de duración fija quedan excluidas. Desactivarlo conserva el período concedido. Pausar, registrar un pago o sustituir el plan interrumpe la cadena de renovaciones.

Aplicar la migración `1798333700000_monthly-courtesy` antes de actualizar la API. Cada cinco minutos el servidor comprueba vencimientos según la fecha de Ecuador y registra un mes sin cargo por período vencido. Omite cuentas inactivas y comprobantes pendientes. En una copia con los trabajos de Nest deshabilitados, ejecutar únicamente el proceso de cortesías contra la base aislada.

La renovación reciente se muestra en la campana durante siete días. Android genera un aviso local al sincronizar el catálogo en primer o segundo plano. La app recuerda el último evento avisado por cuenta y plan, respeta las preferencias de servicios y las horas de silencio. El momento de entrega depende de la sincronización con el servidor.
