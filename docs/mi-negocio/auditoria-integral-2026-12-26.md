# Mi negocio · Auditoría del recorrido completo

26 de diciembre de 2026 · Base `d5261a2` · Entorno local de SOMA

**Recomendación de salida.** Pausar las funciones nuevas. Antes de abrir el catálogo a clientes reales, aislar el seguimiento por solicitud y corregir las diferencias entre cotización, compras, producción y promociones. Un cliente puede ver una confirmación ajena y el negocio puede aprobar una venta con pérdida.

Se revisaron las decisiones del dueño, del comprador y de quien produce. Las comprobaciones incluyeron servicios reales con PostgreSQL local, funciones de la APK y pruebas de la web. Los casos se crearon con datos sintéticos. La revisión de pantallas se apoya en código y en la [auditoría Android anterior](auditoria-android.md). Quedan pendientes una sesión nueva de principio a fin en dispositivo y una prueba con personas que usan el taller. Esta revisión no modificó el comportamiento de la APK.

## Recorrido de 0 a 100

El número indica la posición en el recorrido. **BD** indica una ejecución con PostgreSQL, **lógica** una prueba de funciones y **lectura** una revisión de código. Los identificadores remiten a los hallazgos de abajo.

| Paso | Acción y situación que puede ocurrir | Resultado y evidencia |
| --- | --- | --- |
| 00 | Entrar sin negocio, crear el taller y volver a consultar | BD. El panel comienza vacío y reconoce al propietario. Las pruebas de dos propietarios rechazan referencias cruzadas a ofertas y fotos. |
| 05 | Registrar proveedor, presentación y precio. Cambiar el precio antes de vender | BD. Se preserva la cotización anterior. La revisión de precios y una promoción nueva usan costos distintos, A4. |
| 10 | Crear receta, registrar rendimiento, trabajo, espera y merma | BD. El ejemplo de harina cobra 20 minutos de trabajo y excluye 10 de espera del costo laboral. Con ingredientes enteros aparece A2. |
| 15 | Incluir una subreceta, repetir un insumo y revisar la compra | BD. Se rechazan ciclos de recetas. La lista cambia de tres a cuatro unidades al confirmar, A3. |
| 20 | Asociar producto, porciones, presentación, empaque y variante | BD. Dos variantes conservan sus propias recetas y precios al cambiar el catálogo. Ver la identificación de variantes en B4. |
| 25 | Escoger original o mejora, portada, galería, logo y visibilidad | Pruebas y lectura. Se comprueban referencias ajenas y medios públicos. Pendiente comprobar en teléfono la nitidez del archivo final y la recuperación tras interrupción. |
| 30 | Simular, fijar el precio de una venta, guardar y recuperar una cotización | BD. La compra posterior no altera el presupuesto guardado. El historial accesible tiene un límite, B2. |
| 35 | Configurar catálogo, campaña, fechas y precios públicos | BD. Se rechazan fechas imposibles y se validan cambios de versión. A2 y A4 afectan el mínimo para descuentos. |
| 40 | Enviar carrito, corregir cantidades, cambiar versión y repetir envío | BD. El carrito comprueba fecha, total y versión. Repetir una solicitud tiene controles. El seguimiento necesita una asociación más estricta, A1. |
| 45 | Cotizar, archivar, retomar o convertir la solicitud | BD y lectura de APK. La cotización archivada sigue disponible para crear pedidos desde el historial, A1. |
| 50 | Elegir cliente, hora y pausa. Reservar o mover la entrega | BD. Se protege la franja frente a reservas concurrentes y se libera al cancelar. Conviene aclarar el alcance de los días bloqueados, B5. |
| 55 | Ver faltantes, pedir al proveedor y proyectar efectivo | Lógica. La reposición detecta un suministro tardío. Caja cuenta la venta antes de que llegue el insumo, A5. |
| 60 | Recibir parcialmente, pagar una parte y cancelar el resto | BD. La recepción repetida queda protegida. El saldo pendiente permanece y en caja solo sale lo pagado. |
| 65 | Comprobar lotes, vencimiento, mínimo y existencia simultánea | BD. Se excluyen lotes vencidos, se prioriza el próximo vencimiento y solo un inicio concurrente consume existencias. |
| 70 | Iniciar producción, ajustar cantidades y reutilizar sobrantes | BD y lectura. Un faltante impide iniciar. Un sobrante conserva valor, pero carece de una fecha propia de uso, B3. |
| 75 | Terminar, comparar costo estimado y real, repetir confirmación | BD. El costo refleja el lote comprado. La versión evita cerrar dos veces. A2 explica una desviación aun sin cambiar de precio. |
| 80 | Cobrar anticipo, repetir envío, entregar con saldo y cobrar el resto | BD. Repetir el anticipo devuelve el movimiento original. El segundo cobro completa la venta. |
| 85 | Cancelar después de producir o devolver después de entregar | BD. La cancelación exige reintegrar el anticipo y conserva el costo. Una devolución comercial tras entregar queda ambigua, B1. |
| 90 | Registrar gasto y separar ventas, caja, crédito y existencias | BD. Se concilian los cuatro conceptos en los escenarios detallados abajo y en la prueba de recepción a crédito. |
| 95 | Consultar resultados del mes y cerrar | BD. El cierre conserva movimientos y rentabilidad en entrega y cancelación. Se simularon las fechas para cerrar un mes pasado. |
| 100 | Volver al panel, inspeccionar historial y preparar el siguiente ciclo | BD. La cotización mantiene su costo y el lote restante su valor. Queda pendiente probar recuperación tras pérdida de red, cambio de cuenta y reinicio de Android. |

## Conciliación independiente

[Prueba de integración permanente](../../backend/test/business-audit-db.e2e-spec.ts). Se parte de una cuenta vacía en cada rama. Un kilo cotizado a $3 se compra a $4. Diez panes consumen 500 g. Se venden a $1,50 cada uno. El trabajo cuesta $2 y el empaque $1. Se registra $1 de luz. Los importes se comprobaron en centavos.

| Concepto | Entrega y cobro | Cancelación con producción terminada |
| --- | ---: | ---: |
| Costo presupuestado | $4,50 | $4,50 |
| Costo producido | $5,00 | $5,00 |
| Inventario restante | 500 g por $2 | 500 g por $2 |
| Entradas de efectivo | $15 | $5 |
| Salidas por compra, gasto y eventual reintegro | $5 | $10 |
| Caja final desde cero | $10 | −$5 |
| Ventas con costo medido | $15 | $0 |
| Resultado tras gastos | $9 | −$6 |

El anticipo de $5 se envió dos veces con la misma secuencia. En ambas ramas se contabilizó una vez. La caja y el resultado difieren porque queda materia prima y el trabajo y empaque son costos de producción sin salidas de caja independientes en este ejemplo. El caso cancelado también demuestra que se puede operar con saldo de caja negativo. Conviene advertir que falta registrar financiación o efectivo inicial.

La prueba mueve fechas únicamente en el negocio sintético recién creado para simular enero de 2020. Comprueba el cierre contable del ejemplo. El comportamiento al cruzar medianoche y el cambio real de mes requieren una prueba separada.

## Hallazgos reproducidos

### A1 · Alta · Un enlace rechazado muestra un pedido ajeno

1. Sol solicita un producto para el 10 de enero. El negocio cotiza y archiva la solicitud. El enlace de Sol devuelve `declined`.
2. Desde la cotización conservada se crea un pedido para Bea, el 11 de enero.
3. Al consultar el enlace de Sol, el servicio devuelve `confirmed` y el día 11. En la respuesta observada aparecen producto, precio, descuento, estado y fecha. No aparecieron el teléfono ni el nombre de Bea.

El seguimiento busca el pedido por cotización y da prioridad a su estado. El historial permite usar la cotización sin conservar el contexto del solicitante. **Criterio de salida** — al reutilizar un presupuesto para otra venta debe crearse una copia desvinculada. Un enlace rechazado debe conservar su estado y fecha. Comprobar también pedidos activos, carritos parciales y dos acciones simultáneas. Revisar asociaciones previas antes de cualquier cambio de datos.

Referencias en `backend/src/businesses/cart.ts:120-126`, `orders.service.ts:170-199`, `catalog.service.ts:665-674`, `mobile/src/business/CatalogPanel.tsx:326-335` y `mobile/src/app/socio/negocio.tsx:356-397`.

### A2 · Alta · El costo de una unidad indivisible puede ocultar una pérdida

Un huevo por porción, 10 % de merma, compra unitaria de $1, sin otros costos. Precio $1,50 y meta de margen 20 %. SOMA estima $1,11 y sugiere $1,39. La compra pide dos huevos. Al consumir ambos, el cierre da $2. Una ganancia prevista de $0,39 se convierte en pérdida de $0,50. La campaña con 5 % de descuento acepta $1,43 como válido.

**Criterio de salida** — distinguir costo medio teórico, consumo previsto del lote y desembolso por paquetes. Validar el margen con las unidades que realmente se propondrá consumir. Conservar el costo proporcional de gramos y mililitros. Probar una unidad, diez unidades, merma cero y sobrantes recuperables.

Referencias en `backend/src/businesses/costing.ts:86-90,120`, `shopping.ts:26-44`, `production.ts:130-132`, `campaign.ts:73-86` y `mobile/src/business/RecipeEditor.tsx:398`.

### A3 · Alta · Faltan insumos si se compra desde la cotización

Repetir A2 con un huevo en la receta principal y otro en una subreceta, cada una con 10 % de merma. El costo teórico suma $2,22. La lista de la cotización pide tres huevos por $3. La agenda del mismo pedido confirmado pide cuatro por $4. La primera agrupa antes de redondear y la segunda redondea cada preparación.

**Criterio de salida** — fijar el consumo por etapa una vez y agrupar luego para comprar paquetes. Para un mismo pedido sin stock, la lista del presupuesto debe alcanzar para iniciar la producción sugerida. Con varias órdenes se deben compartir los paquetes sobrantes.

Referencias en `backend/src/businesses/shopping.ts:8-31` y `orders.service.ts:86-89`.

### A4 · Alta · Una campaña nueva puede aprobarse con un costo obsoleto

Sin merma, guardar un huevo a $1 y luego registrar la misma presentación y proveedor a $2. La revisión indica costo original $1 y actualizado $2. Al evaluar una promoción nueva del 5 % sobre $1,50 y margen objetivo 20 %, devuelve costo $1, mínimo $1,25 y precio válido $1,43. Reponer el insumo a $2 dejaría una pérdida de $0,57.

**Criterio de salida** — mostrar qué costo sostiene la promoción y cuándo se actualizó. Recalcular el riesgo de campañas nuevas según reposición o stock elegido. Mantener intactos los precios ya acordados. Verificar subrecetas y varios proveedores.

Referencias en `backend/src/businesses/price-review.ts:22-44` y `campaign.ts:63-86,106-113`.

### A5 · Alta · La proyección de caja presupone que se podrá entregar

En las funciones móviles se fijó el 26 de diciembre, $5 de caja, cero stock, necesidad de 500 g el 27, venta pendiente de $10 y un kilo en tránsito por $6 para el 30. Reposición marca faltante antes del suministro. Caja muestra $15 el 27 y $9 el 30. Si hay que comprar de emergencia por $6 antes del cobro, falta $1. Si además se recibe el pedido original, quedarían $3 al final.

**Criterio de salida** — cruzar fecha de necesidad y llegada antes de descontar el suministro. Distinguir adelantar, comprar adicional o reprogramar. Señalar el cobro como condicionado hasta resolver el faltante. Evitar contabilizar dos compras cuando solo se adelanta la existente.

Referencias en `mobile/src/business/replenishment.ts:22-52`, `cash.ts:48-92` y `inventory.ts:117-136`.

## Otras situaciones y decisiones de producto

| Caso | Evidencia y efecto | Comportamiento recomendado |
| --- | --- | --- |
| B1 · Alta · Devolución tras entregar | BD. Venta entregada de $1,50, movimiento de $1,50 y devolución de −$1,50. Sigue entregada. La fórmula móvil vuelve a mostrar $1,50 por cobrar. Es correcto para revertir un cobro equivocado, pero genera una deuda ficticia si fue un reembolso definitivo. | Diferenciar «Corregir cobro» y «Reembolsar venta». Anticipar el saldo resultante antes de confirmar. Probar devolución parcial, total, venta agrupada y mes ya cerrado. |
| B2 · Media · Presupuesto antiguo | BD. Se guardaron 51 cotizaciones adicionales. El panel devolvió 50. La primera, sin pedido, tampoco aparece en los planes antiguos. El registro queda en la base. | Añadir búsqueda y paginación por fecha, cliente cuando exista y producto. Verificar las posiciones 49, 50 y 51, incluida una cotización pendiente de convertir. |
| B3 · Media · Sobrantes del taller | Lectura. El lote generado al terminar conserva receta, origen y valor. Se inserta sin caducidad y la selección móvil compara la receta. No se comprobó con un lote envejecido. | Mostrar elaboración y antigüedad, permitir indicar una fecha de uso y retirar los vencidos de la selección. Probar consumo parcial, descarte y cambio de versión de receta. |
| B4 · Media · Variantes con nombres repetidos | Lectura. La tarjeta filtra por categoría para elegir portada, pero calcula el mínimo sobre el grupo completo. El carrito y el seguimiento identifican por nombre de producto. Dos opciones llamadas «Grande» de familias diferentes pueden confundirse. | Probar «Torta / Grande» y «Caja / Grande» en el mismo carrito. Mantener familia, presentación y precio hasta la entrega. Aclarar si el filtro debe restringir las opciones. |
| B5 · Media · Día cerrado | BD y lectura. El bloqueo se anuncia para solicitudes web nuevas. La venta agrupada comprueba el cierre y la vía individual permitió reservar el día bloqueado. Esto puede ser una excepción manual deliberada. | Definir la regla para una solicitud recibida antes del bloqueo. Advertir al dueño en reserva y reprogramación, tanto individual como agrupada, manteniendo entregas acordadas. |

**Dónde revisar**

- B1 en `mobile/src/business/orders.ts:33-35`, `OrderSheet.tsx:604-609` y `backend/src/businesses/orders.service.ts:270`.
- B2 en `backend/src/businesses/businesses.service.ts:133-150` y `mobile/src/app/socio/negocio.tsx:347-356`.
- B3 en `backend/src/businesses/inventory.service.ts:44-48,452` y `mobile/src/business/RunSheet.tsx:57-58`.
- B4 en `frontend/src/lib/catalogVariants.ts:20-30`, `frontend/src/app/catalogo/[code]/Store.tsx:581,625,806` y `backend/src/businesses/cart.ts:120`.
- B5 en `mobile/src/business/CatalogPanel.tsx:677-681`, `backend/src/businesses/sales.service.ts:181-186`, `orders.service.ts:170-219` y `cart.ts:73-76`.

## Qué probar en la siguiente pasada presencial

| Escena | Procedimiento | Criterio de aceptación |
| --- | --- | --- |
| Primera venta con una mano | Cuenta nueva, pantalla pequeña, teclado abierto, texto ampliado. Crear materia prima, receta, producto y pedido desde cero. | El próximo paso se encuentra sin memorizar el menú. Atrás conserva lo escrito o pide confirmación. El teclado deja visible el error y la acción. |
| Dos clientes y dos dispositivos | Enviar dos carritos similares. Abrir un presupuesto en un equipo y archivar o reservar en otro. Repetir con carrito parcialmente aceptado. | Cada enlace muestra exclusivamente su solicitud. Una pantalla desactualizada exige revisar antes de confirmar. |
| Red interrumpida | Cortar la conexión tras enviar una cotización, anticipo, recepción y cierre. Volver a abrir y reintentar. | El dueño distingue operación pendiente de confirmada. Hay un único efecto por intención. La protección de los cobros no acredita la de los demás formularios. |
| Foto real y tienda | Elegir original y luego mejora en productos distintos. Reiniciar durante la edición. Revisar galería, portada, miniaturas, precio oculto y variantes en móvil y PC. | Imagen original recuperable, elección persistente, detalle legible al ampliar y únicamente medios autorizados en la web. |
| Jornada complicada | Dos pedidos comparten insumo. Proveedor se retrasa, un lote vence y un cliente cancela durante la preparación. | Agenda, efectivo y compras indican el mismo faltante. El costo consumido se reconoce una vez y el anticipo se devuelve una vez. |
| Cierre y crecimiento | Entregar cerca de medianoche en Ecuador, cobrar al mes siguiente, cerrar y volver a entrar con cientos de pedidos. Alternar propietarios. | Cada movimiento pertenece a su fecha. La vista conserva el cierre, separa cuentas y recupera el historial. Medir tiempos de apertura y memoria en Android. |

## Verificación y límites

- Pasaron 1.432 pruebas unitarias de backend, 311 móviles y 727 web en las suites completas. Esas cifras incluyen áreas ajenas a Mi negocio. También pasaron las 11 pruebas de integración de negocio con PostgreSQL en cinco archivos, incluidas las dos ramas nuevas.
- Pasaron la compilación Nest, TypeScript y lint de móvil, y ESLint del archivo nuevo. El chequeo global de backend con `npx tsc --noEmit` informó 24 errores en archivos previos. Dos corresponden a `backend/test/businesses-db.e2e-spec.ts:147,150` al acceder a cotizaciones sin descartar el panel vacío. El resto está en scripts, simulación y pruebas de otros módulos. Ninguno señala el archivo nuevo.
- Para repetir las integraciones, desde `backend/` con `TEST_DATABASE_URL` configurada hacia PostgreSQL local de pruebas migrado, ejecutar `npm run test:e2e -- --runInBand business`. Sin esa variable se omiten las suites de base de datos. Los ejemplos A1 a A5 se ejecutaron como diagnósticos locales independientes. Las pruebas nuevas preservan los dos recorridos correctos. Cada arreglo debe incorporar una prueba de regresión del hallazgo correspondiente.
- Las pruebas de servicios no recorren la autenticación HTTP, la validación de todos los formularios ni el enlace público desde un navegador real. No se generó otra APK, no se desplegó y no se tocaron datos de producción.

## Orden de intervención

1. Aislar el seguimiento de cada comprador y verificar el historial de solicitudes afectadas en una copia de prueba.
2. Conciliar unidades, subrecetas, listas y márgenes. Repetir A2, A3 y A4 antes de permitir nuevas promociones.
3. Incorporar la fecha efectiva de abastecimiento a caja y distinguir reintegros de correcciones de cobro.
4. Resolver recuperación de presupuestos, sobrantes, identificación de variantes y calendario.
5. Ejecutar las seis escenas presenciales, documentar capturas y tiempos y volver a evaluar la salida.

## Seguimiento local · 26 de diciembre

**A1 corregido en el entorno local.** Se conserva la cotización archivada para uso interno. El seguimiento y las estadísticas excluyen los pedidos posteriores asociados a esa cotización. Mientras la solicitud está activa, la confirmación individual exige identificarla desde la bandeja. El servidor rechaza una confirmación desactualizada o un archivo posterior a la reserva. Las versiones anteriores de la APK necesitan actualizarse para confirmar solicitudes web individuales.

**Primera venta guiada.** El panel calcula el paso pendiente con los registros guardados. Una persona puede consultar el [ejemplo del primer insumo](primera-venta-insumo.png), agregar más ingredientes, preparar su receta y definir [cómo venderla por cajas](primera-venta-producto.png). El cálculo del precio precede a la reserva. Las cotizaciones web pendientes se mantienen en la bandeja. Las capturas corresponden al emulador Android con datos ficticios. Queda pendiente observar a una persona que use SOMA por primera vez sin ayuda.

### Segunda comprobación local · Costos, compras y caja

| Caso | Resultado al repetir el ejemplo |
| --- | --- |
| A2 | Un huevo útil con 10 % de merma requiere retirar dos unidades. Costo previsto y real de $2. A $1,50 se pierden $0,50. Para un margen del 20 % se sugieren $2,50. |
| A3 | La cotización y la agenda piden cuatro huevos para las dos preparaciones. Se suma el consumo de cada preparación antes de comprar paquetes. |
| A4 | Al pasar el precio del huevo de $1 a $2, la revisión y la campaña detectan $2. La promoción a $1,43 queda fuera del margen. La comprobación usa el último precio registrado del mismo proveedor, unidad y tamaño. Las cotizaciones guardadas mantienen sus importes. |
| A5 | Si el insumo se necesita el 27 y llega el 30, la proyección reserva la compra urgente y conserva la original. Con $5 iniciales y una compra urgente de $6 faltará $1 antes del cobro. Si se cobran $10 y se pagan ambas compras quedarán $3. Si el proveedor adelanta el suministro al 27 se elimina la reserva adicional. |

La reserva es una estimación. No crea compras ni movimientos. La llegada se evalúa por día, sin hora de recepción. El saldo previsto presupone que el negocio cubre los faltantes y puede entregar. El costo final sigue dependiendo de los lotes consumidos y los ajustes reales de producción.

Pasaron 34 pruebas unitarias del módulo de backend, 11 integraciones con PostgreSQL y 314 pruebas móviles. Se corrigieron los dos errores de tipos en las pruebas de negocio. El chequeo global de backend sigue mostrando 22 errores en otros archivos.

### Tercera comprobación local · Después de aceptar el pedido

**B1.** En pedidos entregados y ventas completas entregadas se distingue entre corregir un cobro y reembolsar definitivamente. Si una venta de $15 estaba pagada y se devuelven $5, la corrección deja $5 por cobrar. El reembolso definitivo deja la venta en $10 y el saldo en cero. Ambos registran la salida de caja. Solo el definitivo se descuenta del resultado del mes del movimiento. Las ventas por producto mantienen el valor registrado al entregar. Las devoluciones anteriores conservan su clasificación. La migración `1798330800000_business-commercial-refunds` se aplicó únicamente en PostgreSQL local de pruebas.

Se comprobó el reintento de una devolución, la devolución parcial agrupada, el rechazo antes de entregar y la conservación de un cierre anterior. La APK actualizada envía también el estado que el dueño revisó al cancelar. El servidor comprueba cambios en producción y cobros y, en pedidos individuales, en la fecha y hora de entrega. Los clientes antiguos que omiten esos datos no tienen la misma protección adicional.

**B2.** En Cotizaciones, «Cargar cotizaciones anteriores» recupera hasta 50 registros adicionales. La búsqueda cubre los cargados. La prueba de 51 cotizaciones incluye 50 con la misma fecha y un intento de consultar desde otro negocio.

**B3.** Al guardar porciones sobrantes, se puede elegir «Usar hasta» por preparación. Ese día sigue incluido. Después se impide reutilizar el lote. El negocio decide la fecha. Los sobrantes sin fecha mantienen el comportamiento anterior.

**B5.** Se impide aceptar o mover una entrega web a un día bloqueado y se conserva la fecha previa si el cambio falla. En una venta manual la APK muestra un aviso y permite acordar una excepción. Las reservas existentes se mantienen.

Se verificaron 315 pruebas móviles, 34 unitarias del módulo, 11 integraciones de negocio y 123 pruebas de la pasarela móvil. Quedan pendientes B4, la validación visual de estos formularios en Android y las escenas presenciales.

### B4 y primera venta en Android · 26 de diciembre

**B4 corregido.** Al filtrar una categoría, solo sus variantes participan en la selección y el precio mínimo. Si queda una opción se muestra su nombre completo. El carrito y la bandeja distinguen «Torta · Grande» de «Pan · Grande». Cada solicitud nueva conserva el grupo al cotizar y consultar el seguimiento, aunque el negocio lo renombre. La migración local `1798330900000` deja las solicitudes anteriores sin grupo para evitar atribuirles uno incorrecto.

**Recorrido en emulador Android 15.** Se usó la aplicación de desarrollo con sesión ficticia, servicios locales y PostgreSQL de pruebas. Tras reiniciar el entorno se repusieron los mismos datos de producto para repetir la cotización. La receta simplificada sirve para verificar las cuentas.

1. Se creó Casa Miel y se registraron harina a $2 por kg, una receta de 12 porciones con 250 g y 20 minutos a $6 por hora, y una caja de cuatro a $6 con $0,50 de empaque.
2. Se [cotizaron tres cajas](primera-venta-calculo.png), se ajustó a dos y se volvió a tres. La ganancia pasó de $14 a $8,50 y volvió a $14. Se conservó el costo de una tanda y cambió el número de empaques.
3. Se [creó el primer cliente](primera-venta-cliente.png) sin teléfono y se confirmó la entrega de las 21:00. El [abono de $5](primera-venta-abono.png) dejó $13 por cobrar. La pantalla explicó que para cancelar había que devolver el importe recibido.
4. La preparación detectó el faltante de 250 g de harina. Se registró una compra de 1 kg desde el servicio local y se cobró el saldo en la aplicación. Al preparar y [revisar el costo real](primera-venta-costo.png) se comprobaron $0,50 de harina, $2 de trabajo y $1,50 de empaque. Se volvió al formulario y se confirmó el cierre.
5. Se marcó listo y se registró la entrega. El [historial](primera-venta-historial.png) mostró el pedido entregado, pagado y sin saldo.

Quedan por comprobar el formulario de compra en Android, el recorrido con autenticación y pasarela completas y la prueba presencial con una persona sin experiencia. El emulador permite detectar obstáculos de interfaz, pero la comprensión de los términos requiere observación directa.

### Compra desde la preparación · 26 de diciembre

Se verificó el formulario de compra en Android 15 con la aplicación de desarrollo, un pedido ficticio confirmado y los servicios de negocio conectados a PostgreSQL local. El pedido requería 250 g de harina y el negocio no tenía existencias.

1. Al iniciar la preparación, SOMA indicó el [faltante de harina](compra-pedido-faltante.png) y sugirió un paquete de 1.000 g del proveedor de la receta.
2. Se escribió un total de $3 y después se cambió la cantidad de uno a dos paquetes. El [resumen de compra](compra-pedido-confirmar.png) conservó el total del recibo. El importe se registra como salida de caja, por lo que solo corresponde a compras pagadas y no debe repetirse como gasto.
3. Al guardar, la aplicación [volvió al mismo pedido](compra-pedido-actualizado.png) con los 250 g previstos. Se revisó y confirmó el consumo por separado.
4. El [inventario restante](compra-pedido-stock.png) coincidió con la base local. De los 2.000 g ingresados quedaron 1.750 g. El consumo de $0,38 y los $2,62 restantes suman el total pagado. Se comprobó una única salida de $3 en caja.

Las pruebas automáticas incluyen ingredientes compartidos entre etapas, cambios de cantidad, vencimientos y actualizaciones de precio del mismo proveedor. La sesión de prueba omitió la autenticación y la pasarela. Queda pendiente observar a una persona principiante y recorrer las compras a crédito y los pagos parciales a proveedores.

### Proveedores y compras a crédito · 26 de diciembre

Se probó en Android 15 con un negocio ficticio y PostgreSQL local. Se usó una sesión de desarrollo que accedía directamente a los servicios del backend. Las compras directas con saldo generan una orden ya recibida para enlazar la deuda sin cerrar entregas pendientes. Las cuentas manuales de Caja se mantienen separadas de las compras a proveedores.

| Operación con Molino | Comprado acumulado | Pagado acumulado | Pendiente |
|---|---:|---:|---:|
| [Compra de 4 kg con abono inicial](proveedor-compra.png) | $8 | $3 | $5 |
| Abono de $2 desde Proveedores | $8 | $5 | $3 |
| [Recepción de otra orden de 1 kg a crédito](proveedor-cuentas.png) | $10 | $5 | $5 |
| [Pago completo de la segunda cuenta](proveedor-historial.png) | $10 | $7 | $3 |

Al final quedaron dos lotes por $8 y $2, una sola cuenta pendiente de $3 y una salida acumulada de caja de $7. El negocio de prueba empezó sin capital registrado. El saldo de caja fue de −$7. Las dos cuentas se ordenaron por vencimiento y el pago de la segunda mantuvo el saldo de la primera.

Las pruebas automáticas incluyen reintentos, compras concurrentes, pagos excesivos, fechas inválidas, cancelación de paquetes pendientes y cambio entre modalidades de pago. No se requirieron migraciones. Quedan pendientes el recorrido autenticado de extremo a extremo y la observación presencial con usuarios principiantes.

### Caja y Resultados · 26 de diciembre

Prueba local en Android 15 con sesión ficticia y datos preparados mediante los servicios del backend. El negocio empezó con un aporte de $20. Compró $8 de harina, pagó $3 al recibirla y abonó $2 después. Registró $1 de transporte. Entregó una venta de $18 con costo de producción de $4 y cobró $6. Tenía otro pedido de $6 todavía sin entregar.

| Pantalla | Comprobación |
|---|---|
| [Caja](finanzas-caja.png) | El saldo registrado de $20 cubre los $3 pendientes al proveedor. Quedarían $17 tras reservar esa deuda. |
| [Detalle del día](finanzas-detalle.png) | Entraron $26 por capital y cobros. Salieron $6 por compra, abono y transporte. El inventario comprado a crédito no se descuenta dos veces. |
| [Cuentas](finanzas-cuentas.png) | El cliente debe $12 de lo entregado. Los otros $6 corresponden al pedido en curso. |
| [Flujo](finanzas-flujo.png) | La proyección supone que se cobran hoy los $12 de lo entregado, luego $6 al entregar el pedido en curso y se pagan $3 al proveedor. El saldo previsto de $35 no cambia el efectivo registrado. |
| [Resultados](finanzas-resultados.png) | La ganancia de $13 se obtiene al descontar de la venta entregada los $4 de producción y $1 de transporte. El aporte de $20 aumenta la caja sin contribuir a la ganancia. |

El flujo de siete días usa la fecha prevista para pedidos abiertos. Si la entrega ya ocurrió, supone que se cobra hoy lo que queda pendiente, incluso cuando se entregó antes de la fecha prevista. Este supuesto se aplica cuando no hay una fecha de pago acordada. La revisión visual omitió autenticación y pasarela. Queda pendiente validar la comprensión con usuarios principiantes.

### Ventas a crédito · 26 de diciembre

1. En **Mi negocio → Por cobrar**, abre el pedido o la venta completa. Si el cliente pagará otro día, toca **Fecha de pago acordada** y elige el día. En la [confirmación](credito-acuerdo.png) se revisan el saldo y la fecha. Para deshacer el acuerdo abre el calendario y elige **Quitar fecha**.
2. En [Saldos](credito-saldos.png) los cobros se ordenan por la fecha prevista. La entrega del pedido conserva su propia fecha. Las ventas conjuntas tienen un solo acuerdo para todos sus productos.
3. Cuando recibas dinero, usa **Registrar cobro**. En la [prueba de abonos](credito-abonos.png), de una venta de $18 se recibieron $6 y luego $4. Quedaron $8 para el 31 de diciembre y otros $6 por un pedido diferente.
4. En Caja, el flujo de siete días usa el saldo pendiente. Un vencimiento pasado se estima para hoy y una fecha posterior a la semana queda fuera de la proyección. Registrar el acuerdo no genera un movimiento de dinero.

La fecha es opcional, puede ser desde hoy y es independiente de la entrega. No se generan cuotas ni se cobra automáticamente. Se probó en Android con un negocio ficticio, servicios locales y PostgreSQL de pruebas. Se omitieron autenticación y pasarela en la sesión visual. Se recreó el escenario con el acuerdo guardado para probar el segundo abono. Las pruebas de integración cubren cambios de saldo, conflictos de fecha, aislamiento entre negocios y ventas conjuntas.
