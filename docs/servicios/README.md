# Servicios de SOMA

## Resumen financiero

En **Administración → Servicios** se abre el [resumen financiero](resumen.png), también disponible en [pantallas pequeñas](resumen-movil.png). El mes inicial corresponde a Ecuador continental. Selecciona otro mes con ingresos para consultar el desglose.

- El total incluye las liquidaciones vigentes por fecha de entrega y los pagos individuales por fecha de registro. Una renovación anticipada entra completa al registrarse. La cuenta personal receptora se consulta en el detalle de cada liquidación. El total reúne todas las cuentas destinatarias.
- Una reversión retira el ingreso del mes original. Si se vuelve a liquidar, se muestra en la nueva fecha de entrega. Los pagos tardíos de los socios reducen los anticipos abiertos.
- La sección de estado actual siempre corresponde a hoy, incluso cuando se consulta un mes anterior. Las suscripciones se cuentan por persona y servicio según el último movimiento. Una suscripción vencida no implica una deuda.
- Pulsa una liquidación para abrir el grupo o un vencimiento para gestionar la cuenta. La vista es informativa y no genera movimientos.

La prueba visual de abril usa un corte de $0,85 y dos cobros individuales simulados de $7,50 y $2,50. El total es $10,85. Los anticipos pendientes de $1,35 incluyen $0,50 de marzo.

## Gestionar servicios

En **Administración → Servicios → Gestionar servicios**, el administrador principal elige un plan y busca al grupo o a la persona. Para los planes individuales, la frecuencia inicial es mensual. **Editar tarifa** permite fijar el precio del periodo en dólares y una duración de 1 a 36 meses. Los cambios se aplican a próximos cobros y conservan las tarifas de periodos ya pagados.

| Plan | Precio inicial | Cobertura |
| --- | ---: | --- |
| Administración de grupos | Según el grupo | Se liquidan los cargos de gestión emitidos y vencidos. |
| Finanzas personales | $2,50 | Un perfil por persona. Los perfiles nuevos comienzan en cero y se conservan los saldos anteriores. |
| Mi negocio | $3,75 | Gestión y biblioteca multimedia. |
| Mi negocio con web | $7,50 | Gestión y catálogo público si la funcionalidad está habilitada y el propietario publica su página. |

## Administración de grupos

Elige el grupo y el ciclo en el [panel de Servicios](panel.png). La tarifa se configura en el grupo. El [panel de corte en móvil](corte.png) y la vista de caja comparten el mismo módulo de [pago de gestión](../pago-de-gestion.md). El interruptor habilita la liquidación automática hacia la cuenta personal seleccionada. No cambia los permisos de los administradores delegados.

El corte respeta el importe de cada cargo, aunque cambie la tarifa. En la prueba local, dos cargos de $0,50 y $0,85 sumaron $1,35, con una tarifa actual de $1,25. Los pagos tardíos liberan los anticipos y no generan un nuevo ingreso. No registres el corte como una suscripción individual.

## Registro de cobros individuales

1. Verifica que recibiste el dinero y revisa el importe. Usa una referencia única, por ejemplo el número de recibo de caja.
2. Confirma **Registrar cobro y activar**. Revisa la fecha de renovación y el historial.
3. Para renovar, registra otro pago. Se conserva el tiempo pagado. Las renovaciones anticipadas empiezan al finalizar la vigencia anterior. Para cambiar entre los dos planes de negocio espera al vencimiento.
4. **Suspender** y **Reactivar** mantienen el vencimiento. El acceso vence al comenzar la fecha de renovación en Ecuador continental. La renovación de una cuenta suspendida reactiva el acceso.

## Alcance de la prueba local

- El primer cobro incorpora cada combinación de cuenta y servicio al control de suscripciones. Sin registros se conserva el acceso previo, incluso para cuentas nuevas.
- El registro manual documenta dinero recibido. Los servicios individuales se registran por separado de la gestión de grupos.
- La migración local es `1798331100000_service-subscriptions.ts`. El catálogo mantiene la condición de entorno `SOMA_LOCAL_CATALOG`. Las capturas se hicieron con una sesión simulada, el panel web, un adaptador local del servicio y datos ficticios en PostgreSQL. Se probaron los permisos por separado.

## Renovación de planes individuales

El primer pago se registra desde Administración. Los siguientes pueden revisarse con comprobantes de la APK.

1. En **Gestionar servicios → Editar tarifa**, configura de 0 a 30 días de gracia. El valor inicial es cero. Cada cobro conserva las condiciones con las que se registró. Por ejemplo, si el plan vence el 26 de diciembre y tiene tres días de gracia, el acceso continúa los días 26, 27 y 28. El corte es al comenzar el 29 en Ecuador continental.
2. El socio consulta sus planes en **Perfil → Mis servicios**. Desde siete días antes del vencimiento también aparece el aviso en Inicio. Los avisos se consultan al abrir las pantallas con internet. No se envían mensajes externos.
3. Después de hacer el pago, el socio escribe la referencia y elige una [imagen del comprobante](renovacion-android.png) de hasta 675 kB. Conviene ocultar los datos ajenos a la operación. El envío queda pendiente y el plazo sigue corriendo.
4. En **Administración → Servicios**, [abre el comprobante](revision-web.png) y comprueba el ingreso en la cuenta de destino. Si hay errores, solicita una corrección con el motivo. El socio puede reenviarlo. La validación es manual. No se realizan débitos ni se verifica el banco automáticamente.
5. Al aprobar, el sistema registra un solo cobro con las condiciones enviadas y renueva desde el fin del periodo pagado o desde hoy si ya venció. Una suspensión manual requiere reactivación previa. La [confirmación](renovado-android.png) aparece durante 24 horas. El socio puede consultar la nueva fecha en Perfil.

La migración local es `1798331200000_service-renewals.ts`. Los comprobantes se almacenan en PostgreSQL y solo el administrador principal puede abrir imágenes pendientes. Aún no hay eliminación programada de imágenes revisadas. Antes del despliegue conviene definir el plazo de conservación.

Se verificó el recorrido con una pantalla aislada del componente móvil en el emulador Android, el panel web en Chrome, sesiones de prueba y un adaptador local del servicio conectado a una copia de PostgreSQL. La pasarela móvil se probó por separado. Las capturas muestran datos ficticios.

## Administración desde Android

Entra con una cuenta de administración de SOMA y abre **Servicios**. Necesitas conexión. Desliza hacia abajo para actualizar.

1. En [Resumen](android-resumen.png) consulta el mes en curso en Ecuador. El total suma pagos individuales y transferencias vigentes de grupos. Los anticipos incluidos en las transferencias se cuentan una sola vez. Abre un vencimiento para ver la ficha.
2. En **Titulares** busca por nombre, cédula o teléfono. La [ficha](android-titular.png) muestra contratos, historial y grupos del titular. Pulsa un grupo para abrir su configuración. La tarifa de administración proviene del grupo y su transferencia sigue el circuito automático existente.
3. Para registrar un pago ya recibido elige el plan, escribe la referencia y [confirma el importe y el inicio](android-pago.png). Una renovación anticipada prolonga el periodo pagado. Para cambiar entre las modalidades de Mi negocio espera al vencimiento. Pausar o reanudar conserva la fecha de vencimiento.
4. En **Revisar** abre la imagen del comprobante, verifica el ingreso y confirma la aprobación o indica el motivo para pedir una corrección. Si la conexión falla al confirmar, actualiza y consulta el historial antes de reintentar.

Las capturas muestran el componente nativo en un emulador con datos ficticios.

### Condiciones y beneficios

En **Resumen → Ingresos por plan** toca una fila para modificar el precio total del período, la duración de 1 a 36 meses, la gracia de 0 a 30 días y el aviso de 1 a 30 días. [Compara los valores antes de confirmar](android-plan.png). Un cambio conserva los períodos ya concedidos y las condiciones de los comprobantes pendientes. La aplicación muestra los cambios del plan entre las últimas 100 modificaciones globales con fecha y responsable. La base conserva el historial completo desde la migración `1798331300000_service-terms`.

El aviso se muestra al abrir el inicio de la app del titular. El valor inicial es de siete días. El envío de comprobantes se habilita siete días antes del vencimiento, independientemente del aviso. No hay mensajes externos ni notificaciones en segundo plano.

En **Titulares → Activar o renovar** selecciona el plan y elige el tipo de operación.

- **Normal** registra el importe de lista y exige la referencia del comprobante.
- **Descuento** resta una cantidad fija en USD solo para el período elegido. Registra el motivo y la referencia del importe neto recibido.
- **Cortesía** concede [un período completo sin cobro](android-cortesia.png). Requiere motivo y queda registrada con valor cero.

La proyección de los próximos 30 días suma una renovación por suscripción de pago activa que vence en ese plazo. Usa el importe del comprobante pendiente cuando existe y, en los demás casos, la tarifa vigente. Excluye grupos, cortesías, pausas, períodos de gracia y vencimientos pasados. El ingreso real se calcula por separado.

### Centro de recaudación

Abre **Servicios → Cobros** con la cuenta de administración de SOMA. El [resumen mensual](android-cobros.png) incluye el mes actual y permite elegir cualquier mes con ingresos. Las suscripciones se cuentan por fecha de registro e importe neto. Las entregas de grupos se cuentan por fecha de transferencia, incluso si la gestión corresponde al mes anterior. Las reversiones retiran la entrega del historial de ingresos. Una nueva entrega se registra en su propio mes.

En **Movimientos del mes** filtra por plan, transferencias o [diferencias por revisar](android-diferencias.png). El total superior siempre corresponde al mes completo. Busca los pagos por referencia o titular y toca un pago para abrir la ficha. En **Resumen → Renovaciones** los vencimientos siguen mostrando el estado de hoy. Si ya hay un comprobante pendiente, puedes abrirlo directamente desde esa lista.

La conciliación compara cada entrega con el ingreso vinculado en la cuenta personal de SOMA. Comprueba que esté vigente y coincidan destinatario, tipo de movimiento, importe y fecha. Si falta el ingreso o hay una diferencia, el importe sigue incluido en el total registrado y queda fuera del subtotal conciliado. El filtro permite localizarlo sin mover dinero. La aplicación no consulta extractos bancarios.

En el [detalle de la entrega](android-entrega.png), el ejemplo muestra $6,80 pagados y dos anticipos de $0,85 cada uno. La entrega fue de $8,50. Tras recuperar $0,85 queda otro tanto pendiente. Los pagos tardíos reducen el saldo por recuperar y no generan un segundo ingreso por gestión.

### Primera contratación desde Android

Aplica la migración `1798331400000_service-enrollment` antes de actualizar el servidor. Permite guardar una solicitud sin contrato anterior y crea la configuración de pago inicialmente vacía. Los cobros, contratos y accesos previos se conservan.

1. Como administrador de SOMA abre **Servicios → Resumen → Cómo pagar a SOMA**. Escribe los datos de recepción de pagos y revisa el texto antes de publicarlo. Es común a los planes individuales y visible para los socios. Vaciar el texto pausa las nuevas contrataciones y mantiene las solicitudes recibidas y las renovaciones.
2. Como titular entra en **Perfil → Mis servicios → Explorar planes**. Toca **Comparar planes** para [ver las diferencias](android-planes.png) entre los servicios disponibles. Los servicios ya contratados tienen su propia sección de renovación. Finanzas personales y Mi negocio son independientes. La administración de grupos se liquida desde el grupo.
3. Prueba un servicio, pulsa **Elegir plan** y comprueba [precio, vigencia y forma de pago](android-contratar.png). Los datos bancarios de la captura son ficticios. Si antes disponías de acceso sin contrato, la aprobación del primer pago establece el vencimiento del servicio. Mi negocio sin web deja fuera de línea el catálogo público.
4. Tras pagar, añade la referencia y la imagen del comprobante. Confirma el envío. Mientras el pago de Mi negocio está en revisión, se oculta la otra modalidad. Si cambia la tarifa o se actualizan las instrucciones antes de enviar, vuelve a consultar el plan. Si ya pagaste, verifica la operación con SOMA antes de repetirla.
5. En **Servicios → Revisar** el administrador identifica cada comprobante como alta o renovación. Contrasta el ingreso antes de aprobar. Si pide una corrección, el titular verá el motivo en Inicio y Perfil y podrá volver a enviarlo. Al aprobar se registra el ingreso y comienza la vigencia del plan.

La aprobación es manual. La aplicación no ejecuta la transferencia bancaria ni realiza débitos automáticos.

### Tienda de servicios

En **Perfil → Mis servicios → Explorar planes** puedes probar cada servicio disponible. El precio y el período que aparecen junto al nombre corresponden al plan configurado en SOMA. Las demostraciones usan datos de ejemplo en el teléfono y no guardan cambios en la cuenta.

- En [Finanzas personales](tienda-finanzas.png), cambia el presupuesto de alimentos para ver cómo se ajustan los gastos y el saldo.
- En [Mi negocio](tienda-negocio.png), cambia la cantidad de brownies del pedido. El costo incluye un empaque por pedido.
- En [Mi negocio con web](tienda-web.png), alterna entre Miel, Bosque y Ébano para previsualizar tres de las plantillas disponibles. La elección solo afecta a la muestra.

La comparación aparece cuando hay al menos dos opciones para contratar. Con texto grande o pantallas estrechas, la tienda usa una lista de funciones por plan. Cuando se pausan las contrataciones puedes seguir probando los ejemplos.

Durante las 24 horas posteriores a la aprobación de una primera solicitud, [la bienvenida](tienda-bienvenida.png) ofrece un primer paso y un acceso directo al servicio activo en Inicio y Perfil. Las renovaciones mantienen su confirmación habitual. Las capturas proceden del emulador Android con un titular ficticio.

## Promociones y pruebas

En **Administración → Servicios → Resumen**, toca el plan y escribe el descuento en dólares y los días de vigencia. La promoción empieza al guardar. Cuenta el día actual en Ecuador continental y termina al finalizar el último día indicado. Para retirarla, vacía ambos campos y confirma. El historial guarda el precio anterior y el nuevo.

- El precio de bienvenida se aplica solo a la primera contratación en la tienda de un servicio sin historial. La cuenta que ya recibió una prueba puede pagar al precio regular o recibir un descuento individual desde **Titulares**. Los beneficios no se suman.
- El servidor valida el importe al enviar el comprobante. Si caducó la oferta, actualiza la tienda. Al aprobar un comprobante pendiente se respeta el importe enviado y solo ese importe se registra como ingreso.
- Para ofrecer una prueba, abre **Titulares**, elige la cuenta y el plan y pulsa **Cortesía**. Elige 7, 14 o 30 días y revisa antes de confirmar. «Período completo» conserva la cortesía habitual. Hay una sola prueba inicial por servicio. Las dos modalidades de Mi negocio comparten el servicio.
- La prueba vence sin cobro automático ni días de gracia. También pasa al control de suscripciones una cuenta con acceso previo sin contrato. Al vencer pierde ese acceso hasta que se reactive.
- **De prueba a pago** divide los titulares de prueba que ya pagaron el mismo plan entre todos los que lo probaron, incluidos los que siguen en prueba. Es un acumulado. Renovar dos veces cuenta una sola vez. Una cortesía ordinaria no cuenta como prueba.

## Validación en teléfono por USB

Usa la variante de desarrollo **SOMA local** con Metro y datos ficticios. Antes de iniciar el servidor local, verifica que la base de prueba incluya la migración `1798331500000_store-offers`. Comprueba que el gateway local en el puerto 3000 apunte al servidor de prueba. Para usar USB con el teléfono, configura `adb reverse tcp:3000 tcp:3000` y `adb reverse tcp:8081 tcp:8081`. Desde `mobile/` inicia `EXPO_PUBLIC_API_URL=http://127.0.0.1:3000 npx expo start --localhost --port 8081`. La APK de desarrollo necesita Metro durante la prueba.

1. Con el administrador, configura un descuento de $1,25 por dos días en un plan de $7,50. Verifica el importe de $6,25 y la fecha antes de guardar.
2. Como titular de prueba sin historial, compara los planes, abre la demo y verifica el precio regular y el de bienvenida. Envía un comprobante ficticio.
3. Retira la promoción y aprueba la solicitud. Comprueba que el historial muestra $6,25 cobrados y $1,25 de descuento. Verifica el acceso y el precio regular de renovación.
4. Con otra cuenta ficticia, activa una prueba de 14 días. Revisa el aviso de vencimiento, el acceso y que los ingresos no cambien. Registra un pago simulado del mismo plan y comprueba la conversión y la conservación de los días restantes.
5. Repite la navegación con texto ampliado. Comprueba que se pueda cerrar el teclado, leer la confirmación y volver sin guardar.

## Navegación según los servicios de la cuenta

Inicio y Perfil están siempre disponibles. Grupos incluye cuentas propias y a cargo. La tienda sigue en Perfil incluso antes de activar un servicio. La respuesta de `/subscriptions/me` incluye `access.personal`, `access.business` y `shopName`. Se respeta el periodo de gracia y se ocultan los servicios pausados o vencidos. Los perfiles financieros activos y negocios creados antes de la tienda conservan su acceso. Una solicitud inicial pendiente por sí sola no habilita un módulo.

En Mi negocio la barra cambia a Panel, Ventas, Recetas, Inventario y Más. La flecha vuelve al panel del negocio y el botón SOMA permite salir. En Finanzas se usan Resumen, Movimientos, Planificar y Más. Al entrar en un grupo se conserva su navegación interna.

Vista comparativa de los componentes en un ancho simulado de 360 píxeles. Cada bloque representa una cuenta o pantalla diferente.

![Barras de navegación según los servicios](navegacion-por-servicios.png)

### Inicio personalizado

El resumen de servicios incluye el número de pedidos abiertos y la primera entrega en hora de Ecuador. Los productos de una misma venta se cuentan una sola vez. En Finanzas se cuentan los planes y obligaciones que vencen hoy o ya vencieron, excepto recordatorios pospuestos. Estos datos se omiten cuando el servicio está deshabilitado.

Si hay entregas para hoy o atrasadas, Mi negocio aparece antes que Finanzas. Si solo hay pendientes personales para hoy, la agenda financiera se muestra primero. Al tocar Gasto o Ingreso se abre el formulario correspondiente. Para registrar el movimiento hay que completarlo y guardarlo.

[Vista de los componentes de inicio con datos de ejemplo, simulada a 360 píxeles de ancho](inicio-personalizado.png)

### Identidad privada del negocio

En **Mi negocio → Más → Identidad del negocio**, el titular elige un nombre para mostrar en SOMA, una de cinco paletas y un logo PNG o JPEG de hasta 675 kB. También puede tocar el lápiz del panel. Sin imagen, el panel muestra las iniciales. Si hay un catálogo con logo y acceso web, puede copiarlo. La copia es independiente de las futuras ediciones del catálogo.

El editor muestra una vista previa antes de guardar. El cambio aplica al panel y la tarjeta de Inicio. El nombre registrado, la página pública y los pedidos anteriores se conservan. El servidor guarda una miniatura WebP de hasta 160 × 160 píxeles y comprueba la versión para evitar que una edición antigua sobrescriba otra.

La migración `1798331900000_business-identity` añade la columna opcional `businesses.panel_identity`. Las cuentas existentes siguen usando el nombre del negocio y los colores de SOMA hasta que guarden una personalización.

[Editor de identidad](identidad-negocio.png) · [Tarjeta de inicio con la paleta Cacao](inicio-identidad.png). Ambas vistas usan datos de ejemplo simulados a 360 píxeles de ancho.
