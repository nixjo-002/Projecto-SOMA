# Auditoría del panel de administración móvil de SOMA

28 de diciembre de 2026 · Base local `1aceb39c` · Gestión de grupos

## Seguimiento de la primera ronda local

Los hallazgos de abajo describen la versión auditada. La primera ronda incorpora estos cambios en la copia de desarrollo.

| Cambio | Alcance comprobado | Pendiente de probar en Android |
|---|---|---|
| `b1a99b4d` · Usuarios, cierre, reloj y Personal | La selección se limita al filtro y se revisan los nombres antes de confirmar. Se bloquean Cancelar y el fondo durante la transferencia. El reloj informa un fallo al recibir HTTP 500. Personal permite consultar un alta incierta antes de repetirla. | Atrás físico y navegación fuera del diálogo con una transferencia en curso, teclado y listas largas. El bloqueo del diálogo por sí solo no cubre las salidas nativas. |
| `2f0fe4ad` · Caja y Capital | En Caja con datos verificados, «Herramientas de Caja» abre la cuadrícula de acciones. Capital aparece si el grupo usa libros. Se conserva la búsqueda y el filtro por grupo y sesión. Se probaron las rutas de regreso, el permiso de grupo, la visibilidad de acciones y la apertura de Aportes. | Recorrido de cada herramienta con la WebView local y ambos roles. El acceso requiere la app y el frontend de esta ronda juntos. |
| `dc79b9c9` · Préstamos | El plazo usa el año del grupo y el mes de creación en Ecuador. Se probaron febrero tras el 31 de enero, el límite de diciembre y la falta de ciclo. | Legibilidad de la proyección y ajuste del control con una mano. |

La ejecución posterior registró 167 pruebas móviles y 678 del frontend aprobadas. Una prueba exploratoria con el hook de Caja verificó el regreso desde Capital con los filtros intactos, una recarga al volver y la limpieza de la búsqueda al cambiar de grupo o sesión. Se exportó el paquete JavaScript de Android en modo local y se compiló el frontend con Next.js. La compilación requirió separar el formato de fecha de la página de revisión en `abc8f5a4`.

Continúan pendientes, entre otros puntos, el regreso a la fila del cierre anual, la posición del directorio de grupos y la recuperación de las colas de solicitudes tras fallos de carga.

## Decisión recomendada

Corregir primero la selección masiva en Usuarios. Una búsqueda que muestra una sola persona puede preparar la eliminación de varias. Después, asegurar que una transferencia en curso y un cambio fallido del reloj comuniquen su estado real. Para el trabajo diario, recuperar los accesos de Caja y conservar la posición al volver de cada detalle.

Revisé el panel del administrador general y las rutas compartidas con el socio administrador de grupo. Distingo las interacciones reproducidas con componentes locales, las conclusiones del código y las comprobaciones pendientes en Android. No se usaron cuentas reales, servicios remotos, teléfono ni Mi negocio. El alcance es la experiencia de uso. No se evaluaron permisos efectivos del servidor ni se ejecutaron operaciones financieras.

## Cuatro fallos reproducidos

Pruebas con React, jsdom y eventos de usuario sobre los componentes de la copia local. Se sustituyeron dependencias visuales y llamadas de red. En Usuarios se interceptó la entrega de identificadores antes del diálogo. En Cierre se controló cuándo terminaba la promesa. Son pruebas exploratorias temporales, independientes de las suites del repositorio.

| Prioridad y tarea | Cómo reproducir | Resultado observado | Criterio para cerrar el hallazgo |
|---|---|---|---|
| Alta · Usuarios · acción masiva | Cargar Ana, Bea y Cris. Buscar Bea, pulsar «Seleccionar todos» y «Eliminar». | El diálogo recibe los tres identificadores. Se pide confirmación por cantidad. No se ejecutó el borrado. | Seleccionar exactamente las filas visibles. Indicar nombres y cantidad antes de confirmar. Repetir con búsqueda vacía, cambio de estado y resultados sin coincidencias. |
| Alta · Cierre · Ya le transferí | Confirmar una entrega sin adjunto, retener la respuesta, pulsar «Cancelar», desmontar la ventana y resolver la solicitud. | Se llamó a cerrar, luego a completar y de nuevo a cerrar. El administrador puede creer que canceló la operación. Esto no demuestra un doble cargo. | Mientras se registra, impedir el cierre por botón, fondo o Atrás, o mantener una operación visible que se pueda consultar. Con respuesta incierta, reconciliar el estado antes de repetir. |
| Alta · Reloj global | Partir de tiempo simulado, restaurar y devolver HTTP 500 con cuerpo JSON. | Se muestra «Tiempo restaurado a la realidad». El proveedor toma el JSON de error como configuración. También absorbe excepciones. | Conservar la hora previa ante error, indicar el fallo y permitir reintentar. Verificar aplicar y restaurar con respuesta válida, 500, JSON inválido y sin red. |
| Media · Personal · Habilitar gestión | Elegir una persona y rechazar la petición de alta por desconexión. | La promesa queda sin manejar y el botón sigue deshabilitado en «Guardando...». | Liberar el botón al terminar, conservar persona, saldo y fecha. Si se desconoce el resultado, consultar primero si el perfil existe. |

### Dónde se originan

- **Usuarios** — `frontend/src/components/admin/UserTable.tsx` 48–85, 141–185 y 202. El rótulo cuenta `filteredAndSorted`, la selección masiva recorre `users` y eliminar usa todo `selected`. En `frontend/src/app/admin/page.tsx` 364–368 y 426–430 el filtro de estado se aplica antes de entregar las filas. La selección interna sobrevive al cambio de estado. Aprobar y suspender intersectan la selección con la lista del padre, que tampoco incluye la búsqueda interna. Alinear las tres acciones y conservar la selección si se cancela el diálogo.
- **Cierre** — `frontend/src/components/admin/groups/[slug]/annual-closeout/TransferDoneModal.tsx` 25–83 y 121–122. Confirmar y previsualizar consultan `busy`. Cancelar y el fondo siguen activos. Con adjunto, la carga de la prueba precede al registro. Probar también una interrupción entre esas dos fases.
- **Reloj** — `frontend/src/context/TimeContext.tsx` 90–103 y `frontend/src/components/admin/TimeConfigModal.tsx` 32–45. Las dos acciones muestran éxito al resolverse la promesa. La APK abre el diálogo desde `Sidebar.tsx` 167.
- **Personal** — `frontend/src/app/admin/personal/page.tsx` 28–46 y 67. La excepción evita llegar a `setSaving(false)`. Además, la carga inicial combina dos peticiones sin tratamiento de desconexión.

## Tareas disponibles y navegación

Se ejecutaron las funciones puras de `mobile/src/management.ts` y `frontend/src/lib/mobileTargets.ts` sobre el grupo ficticio `sol`. La columna de entrada indica si el puente acepta abrir directamente ese destino. Una navegación interna de la web puede tener otro resultado.

| Destino del grupo | Entrada directa | Caja nativa | Consecuencia para el administrador |
|---|---|---|---|
| overview, reportes, config | Sí | No | Hay pestaña para Miembros, Reportes y Configuración. |
| pagos | Sí | Sí | Se muestra la lista nativa de cobros. |
| fees, prestamos, extra-activity, notificaciones | No | Sí al interpretar la URL | La normalización lleva a Caja y pierde la herramienta solicitada. |
| capital | No | No | El lector de rutas móvil acepta la dirección, pero falta en el menú y en los destinos del puente. |
| reportes con member | No | No | El retorno calculado es Reportes, sin indicador de cierre anual. |
| overview con profile | No | No | El retorno calculado es Miembros, sin búsqueda ni posición en la URL. |

**Alta · Herramientas de Caja.** En `PagosTab.tsx` 569–577 la web ofrece Crear valores, Aportes, Préstamos, Gestión, Actividad, Historial y Eventos, según módulos. `AdminWorkspace.tsx` 91–99 y 138–175 oculta esa vista al mostrar `NativeCash.tsx`. Hay movimientos, cobros y solicitudes en la experiencia nativa. No encontré en su menú habitual un acceso equivalente para generar valores del ciclo, administrar las tablas anuales o abrir Eventos. Añadir «Herramientas de Caja» con accesos por permiso y módulo. Probar que cada acceso llegue a la herramienta concreta y vuelva al mismo grupo, sin exigir abrir un pago.

**Alta cuando el grupo usa Capital.** `GroupConfigTab.tsx` 48 permite configurar los libros. La operación está en `app/admin/groups/[slug]/page.tsx` 250–251. El enlace condicional de `Sidebar.tsx` 417 queda fuera al usar el contenedor móvil. Incorporar Capital en un menú del grupo y en los destinos permitidos, sujeto a autorización. Verificar grupos con y sin libros, ambos roles y acceso denegado. Evitar exponer opciones globales al socio administrador.

**Media · Volver a la tarea.** `ReportsTab.tsx` 30 y 98–130 mantiene el cierre abierto en estado local. La página del grupo 174–180 y 214–219 cambia el componente al abrir el detalle de suspensión. Al regresar con la ruta calculada se monta Reportes con el cierre cerrado. Guardar origen, sección y fila por sesión y grupo. Probar la flecha superior, la X y Atrás de Android por separado. `ManagementView.native.tsx` 123–132 puede usar el historial web antes del retorno calculado.

## Revisión por proceso

Las siguientes observaciones proceden de la lectura del flujo. La última columna define pruebas de aceptación pendientes, incluidas las de ergonomía. Las referencias de componentes pertenecen a `mobile/src/components`, `mobile/src/manage`, `frontend/src/app/admin` y `frontend/src/components/admin`.

| Área y operaciones | Observación | Prueba o mejora |
|---|---|---|
| Usuarios · buscar, editar, activar, suspender, verificar, restablecer acceso y eliminar | `UserTable` separa acciones individuales y masivas. `admin/page` registra fallos de carga en consola. | Identificar a la persona como Apellidos - Nombres en cada confirmación y diferenciar error de lista vacía. Verificar homónimos y cancelación. |
| Solicitudes de perfil y baja · aceptar o devolver con motivo | `ProfileRequestsPanel` y `DeletionRequestsPanel` 32–38 omiten el panel si falla la primera carga. | Diferenciar «sin solicitudes» de «no se pudieron consultar» y reintentar solo la cola afectada. Mantener el motivo tras un fallo. |
| Familias · vincular titular y dependientes | La administración global y la asignación desde Miembros son entradas distintas. | Mostrar grupo, titular actual y resultado del cambio. Probar dos familias con teléfono compartido sin inferir vínculos. |
| Grupos · buscar, abrir, crear, incorporar miembros y eliminar | `AdminGroupsHome` conserva la búsqueda dentro del componente que se desmonta al abrir un grupo. «Administrar» abre otra lista. `groups/page` 57–71 solo registra el error de carga en consola. | Retener búsqueda y posición al volver. Mostrar error recuperable. Para crear, distinguir el alta del grupo de los cargos posteriores. Probar cancelación durante el envío en `CreateGroupModal`. |
| Miembros · ficha, editar, cuentas extra, delegado, avisos, suspensión, retiro y cargos iniciales | `OverviewTab` 121–122, 214–216 y 391–415 concentra operaciones en el menú de cada persona. La ficha se monta aparte. | Conservar filtro de suspendidos y fila. Distinguir «quitar del grupo» de eliminar usuario. Verificar permisos al cambiar de grupo y conservar borradores al volver. |
| Caja · localizar deudor, ver deuda, abonar y consultar historial | `NativeCash` 49–55 y 150–151 oculta solicitudes y pendientes al escribir. El filtro y la búsqueda viven en la vista. | Mantener visible el contador de pendientes, recuperar búsqueda al volver de un pago web y probar cobros consecutivos de dos socios con nombres similares. |
| Movimientos · filtrar, revisar detalle, anular y emitir estado de cuenta | `useNativeCash` conserva la selección de movimientos por sesión y grupo. `ReversePayment` incluye revisión y motivo. `StatementSheet.native` gestiona el documento. | Conservar este patrón. Verificar que el detalle refleje la anulación, que no se pueda repetir y que al cancelar compartir se recupere la lista. |
| Préstamos · solicitudes, cambios, cobro, financiación y reestructuración | `LoanChanges` y `LoanFundingDetail` cubren parte del trabajo nativo. En la herramienta web `LoanRestructureModal` 93 y 185–203 el control indica 60 meses y el botón + sigue incrementando. El servidor valida el ciclo en `loans.service.ts` 578. | Usar el año del grupo y el calendario de vencimientos para limitar ambos controles antes de enviar. Probar última cuota en diciembre y primera fuera del ciclo. No se constató aceptación de un plazo inválido por el servidor. |
| Aportes, gestión, agasajo, actividades, multas, vencimientos y eventos | `CycleChargesPanel`, los modales anuales y `EventsModal` dependen de herramientas web. Ver resultados de actividad no cubre crearla. | Mostrar un resumen previo con grupo, ciclo, conceptos, destinatarios y total. Verificar módulos apagados, valores existentes y recuperación después de un error parcial. |
| Reportes · resumen, liquidez, distribución, ajustes, fondo y cierre | `ReportsTab` agrupa resumen y cierre. El detalle de suspensión interrumpe el recorrido. | Conservar fila y sección, diferenciar simulación de caja efectiva y revisar transferencias con deuda y adjunto. Se conserva la metodología aprobada de intereses. |
| Configuración · módulos, política anual, gestión, multas, meses fallidos, responsabilidades e historial | `GroupConfigTab` compone tarjetas independientes y condicionales. | Mantener la tarjeta abierta al guardar, identificar el grupo en cambios sensibles y mostrar el resultado junto al control. Probar reglas visibles para cada rol. |
| Comunicaciones · bienvenida, PDF, cumpleaños, chat, avisos, sugerencias y automatización | `WhatsappGroupSetting` 24–36 y 71 puede quedar en «Consultando…» tras una primera respuesta fallida. `BirthdaySetting` ya distingue fallo de carga. | Aplicar el estado recuperable a las demás tarjetas. Validar destinatarios, vista previa y reintento sin enviar mensajes reales. |
| Gestión personal de SOMA · movimientos, caja, préstamos, obligaciones, planificación, metas, grupos vinculados y baja | `PersonalWorkspace` 128–146 y 165–189 separa formularios y confirmaciones. La navegación horizontal puede ocultar secciones. El directorio usa el mismo vacío al buscar sin coincidencias y cuando no existen perfiles. | Distinguir los estados y ofrecer limpiar búsqueda. Probar aplazar, anular, desvincular y eliminar con teclado abierto y revisar el mes al regresar. |
| Consulta de socios · grupo, persona, cargo y retorno | `SomaApp` 303–342 recarga al regresar a primer plano y consume Atrás por niveles. Al entrar desde el menú se limpia `workspace`. | Volver al grupo y pestaña de gestión de origen sin arrastrar datos de otra sesión. Probar interrupción durante la consulta. |
| Menú · reloj, versión, actualización y salida | `AdminWorkspace` 258–304 ofrece comprobación de actualización y confirmación de salida. | Comprobar sin conexión, cancelar salida y volver con un formulario abierto. No se consultaron actualizaciones ni se cerró una sesión real. |
| Comprobantes · revisar, asignar y resolver pendientes | La revisión detallada está en [la auditoría de comprobantes](auditoria-comprobantes-whatsapp.md). | Verificar regreso a la cola de origen tanto desde Caja como desde la revisión general. |

## Validación y límites

- Vitest local con Node 24.22.3 y npm en modo sin conexión. Pasaron 166 pruebas móviles en 38 archivos y 668 de frontend en 97 archivos. Las suites existentes no detectaron los cuatro casos exploratorios. Convertirlos en regresiones al corregirlos.
- La revisión cubre las entradas del menú y las familias de operaciones identificadas. No se ejercitó cada combinación de rol, permiso y módulo ni se midieron tiempos reales de uso.
- Para la siguiente pasada visual, usar anchuras de 320, 360 y 412 puntos, nombres largos, texto ampliado, teclado abierto y conexión interrumpida. Registrar por tarea los toques, desplazamientos, datos que hay que volver a introducir y estado al regresar. En Android quedan por comprobar el botón físico, las áreas seguras, la legibilidad y los permisos de archivos.
