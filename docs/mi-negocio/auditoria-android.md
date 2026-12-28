# Mi negocio · Auditoría de la APK

25 de diciembre de 2026 · Android 15 · Casa Miel · Datos ficticios en la infraestructura local.

El primer pedido empezaba a unos 2.000 píxeles del borde superior en una pantalla de 2.400. El menú ocupaba el mismo espacio tras cada elección. Ahora la ficha empieza a unos 850 píxeles y ambas entregas del ejemplo caben con sus acciones. El inicio agrega un toque para entrar a la lista completa y permite abrir la próxima entrega directamente.

| Antes | Inicio nuevo | Pedidos |
| --- | --- | --- |
| ![Menú anterior](ux-antes.png) | ![Resumen del negocio](ux-inicio.png) | ![Agenda después del cambio](ux-pedidos.png) |

## Recorrido paso a paso

| Paso | Hallazgo y cambio | Cómo comprobarlo |
| --- | --- | --- |
| 1. Entrada | El acceso solo mencionaba una parte del negocio. Se amplió el área táctil y se aclara qué se puede gestionar. | Entrar desde la cuenta de prueba y comprobar el nombre del negocio. |
| 2. Alta | No había una indicación persistente del siguiente paso. Se incorporó una guía que parte del primer insumo y termina en el primer pedido. | En una cuenta vacía crear el negocio. Registrar un insumo, crear una receta y vincular el producto. Si el producto ya existe sin receta, la guía sigue pidiendo el vínculo. La lógica se probó con datos simulados. |
| 3. Inicio | La sección inicial dependía de los datos. Ahora se ve un resumen estable y un [menú con tres grupos](ux-menu.png). | Comprobar que dos líneas de la misma venta cuentan como una entrega. El saldo incluye también entregas con cobro pendiente. Usar la flecha o Atrás de Android para volver al resumen. |
| 4. Insumos | Comparar presentaciones requería guardar primero. El [precio normalizado](ux-precio.png) aparece al escribir cantidad y precio. | Probar 500 g a $4,50. Debe indicar $9 por kg. La comparación no modifica el registro. |
| 5. Recetas | Las instrucciones completas y todos los proveedores se repetían en cada ficha. Se pueden desplegar los [detalles](ux-recetas.png) y buscar entre más de cuatro opciones. | Abrir una subreceta. Escribir en el editor y tocar cerrar. Comprobar que [seguir editando](ux-proteccion.png) mantiene el formulario. |
| 6. Productos | El aviso de versión anterior parecía un error y las fotos podían cambiar la altura al llegar. | Consultar una versión previa. Verificar que la receta original se conserva y que las fotos tienen espacio reservado y opción de reintento. |
| 7. Cotizaciones | Una cifra negativa se confundía con los demás importes. Se separaron venta, costo y [resultado previsto](ux-cotizaciones.png). | Buscar cacao. La cotización de 13 unidades muestra $19,50 de venta, $22,60 de costo y $3,10 de pérdida. Una venta conjunta abre el detalle de la venta. |
| 8. Clientes | El listado recorría los pedidos completos por cada cliente. Ahora se agrupan por cliente una vez al cambiar los pedidos. | Buscar por teléfono o por varias palabras, con o sin tildes. Abrir el historial y contrastar el saldo. |
| 9. Pedidos y taller | Los estados eran difíciles de distinguir y las listas extensas se montaban enteras. | Revisar entregas, taller, saldos e historial. Al cambiar de filtro se reinicia el límite de ocho fichas. |
| 10. Inventario | Faltaba un camino directo al primer insumo y era difícil encontrar un lote. | Probar el acceso cuando no hay ofertas, buscar lotes por proveedor y consultar movimientos. |
| 11. Caja y resultados | Con letra grande se partían palabras en las pestañas. Los controles de Mi negocio ajustan la distribución al espacio disponible. | Comparar [inicio al 135 %](ux-texto-grande.png) y [pestañas al 135 %](ux-pedidos-grande.png). En Caja y Resultados se verificaron las cifras de la demostración. |
| 12. Catálogo | Salir o refrescar podía descartar el diseño. Se protege la edición y se confirma la salida. | Cambiar la plantilla y pulsar Atrás. Seguir editando o descartar. Las solicitudes no se publican ni se modifican durante la prueba. |

Se reutilizaron las ilustraciones de SOMA, la paleta, la tipografía y los controles de la aplicación. La mascota respeta las preferencias de movimiento. No se añadieron bibliotecas a la APK. La búsqueda se hace en los datos ya recibidos. Mostrar ocho fichas inicialmente reduce el trabajo visual y las solicitudes iniciales de fotos, pero el servidor sigue enviando las colecciones del negocio.

## Comprobaciones y alcance

Se inspeccionaron las diez secciones de Casa Miel en el emulador. Se probaron la navegación, el filtro de cotizaciones, el detalle desplegable, el cierre del editor y la protección de cambios del catálogo. El alta completa desde cero y todas las mutaciones comerciales no se repitieron manualmente en esta ronda. Las pruebas automatizadas cubren la secuencia inicial, los permisos de visualización según datos disponibles, las ventas agrupadas y la búsqueda sobre 1.001 registros. Esta última prueba mide corrección, no rendimiento gráfico.

### Rendimiento observado

En la APK de desarrollo se reiniciaron las estadísticas con `adb shell dumpsys gfxinfo site.bancasoma.app.local reset` y se realizaron tres pares de gestos verticales de 465 ms en Pedidos por muestra. Se consultaron `gfxinfo` y `meminfo` al finalizar. Se restauró la escala de letra a 1,0. El conjunto de pedidos fue el mismo. La distancia útil de desplazamiento cambió por la nueva distribución.

| Medida | Antes | Después, tres muestras |
| --- | ---: | ---: |
| Tiempo por fotograma en el percentil 95 | 16 ms | 16 / 16 / 16 ms |
| Fotogramas lentos según Android | 5 de 291 | 5 de 270, 3 de 274, 3 de 274 |
| Memoria proporcional del proceso, KiB | 386.056 | 375.143 / 374.413 / 377.861 |
| Código Hermes exportado para Android, bytes | 4.267.590 | 4.289.313 |

La exportación añade 21.723 bytes de código. La medición de memoria depende del estado del proceso y de las recargas de Metro. Las muestras finales se tomaron tras reiniciar la aplicación. Una muestra previa al cambio y tres posteriores en emulador no permiten afirmar una mejora general de rendimiento. Queda por contrastar en un teléfono físico con un catálogo grande de fotografías y con TalkBack.

## Segunda ronda · Editor de recetas

La creación y la edición comparten cuatro pasos. Cada cambio de paso vuelve al principio del contenido y conserva el borrador en memoria mientras el editor esté abierto. La cabecera aparece con una transición de 150 ms que respeta la preferencia de animación de SOMA y la reducción de movimiento del sistema.

1. **[Rendimiento](receta-inicio.png).** Escribe un nombre y las porciones vendibles que salen de una tanda. Si editas una receta, se indica la versión que se creará.
2. **[Ingredientes](receta-ingredientes.png).** Agrega uno por vez, con proveedor, unidad, cantidad útil y [merma](receta-merma.png). Las subrecetas se eligen por versión. Se puede buscar entre más de cuatro opciones. La lista y la revisión muestran hasta ocho registros iniciales y permiten ver más. Quitar un ingrediente requiere confirmación.
3. **Tiempo y costos.** Separa el trabajo activo de la espera. Si usas subrecetas, introduce únicamente el trabajo adicional de la preparación principal.
4. **[Revisión](receta-revision.png).** Comprueba los datos antes de guardar. Puedes volver a los ingredientes sin perder los tiempos. Al cotizar se calculan las tandas de las subrecetas y el costo completo para la cantidad solicitada.

En el emulador se creó «Brownies de cacao» en Casa Miel. Para obtener 270 g útiles de chocolate con 10 % de merma se requieren 300 g. Desde la revisión se añadió la mezcla y se guardó la receta. Se verificaron en PostgreSQL local las 12 porciones, dos ingredientes, 10 % de merma del chocolate, 30 minutos activos a $6 por hora y 40 de espera. En otra receta se comprobó el [aviso por subreceta duplicada](receta-duplicada.png) y se descartó el cambio. La prueba de 80 ingredientes y 20 subrecetas corresponde a la validación automatizada del formulario.

### Ilustraciones y comparación de precios

En Casa Miel se comprobó que escribir «Torta de fresas» en el [registro](iconos-registro.png) muestra una porción de torta. En [productos](iconos-productos.png) la foto propia tiene prioridad. La selección por nombre funciona localmente con 30 ilustraciones WebP. Si el nombre no se reconoce, aparece una bolsa o una cesta según el tipo de registro.

En [insumos](iconos-insumos.png) se compararon dos ofertas de chocolate. Los 500 g a $4.50 equivalen a $9 por kg y los 1000 g a $8 equivalen a $8 por kg. En [inventario](iconos-inventario.png) se mantiene la ilustración junto a la cantidad disponible.

En la [cotización guardada](iconos-comparacion.png) de dos cajas a $9 se verificaron el costo unitario de $6.20, la ganancia media de $2.80 y el resultado total de $5.60. La meta del 0 % no repite la barra del costo.

Pasaron las 210 pruebas móviles, TypeScript, lint y la exportación Android de Expo. La exportación local aumentó de 10 416 038 a 10 981 490 bytes (552 KiB adicionales). Esta medición corresponde a los archivos exportados, no al tamaño de la APK instalada.

### Selección de ilustraciones y seguimiento de precios

1. Toca el lápiz en el formulario de producto o insumo. El [selector](selector-ilustraciones.png) permite buscar entre las 30 imágenes, filtrar por categoría y recuperar la sugerencia automática. La foto de un producto sigue teniendo prioridad.
2. En Insumos, busca el nombre del ingrediente o de un proveedor. Se compara el último registro de cada combinación de proveedor y presentación. El precio destacado corresponde a la unidad de referencia. El desembolso por paquetes completos depende de la cantidad que se quiera comprar.
3. Pulsa [Actualizar precio](actualizar-precio.png) para conservar proveedor, unidad y tamaño. En Casa Miel se registró la mezcla de 500 g a $3.96, un 10 % más que los $3.60 anteriores. El [historial](historial-precios.png) conserva ambas entradas. Para cambiar de presentación o proveedor, usa «Otra oferta».
4. En [Productos](impacto-reposicion.png), la caja de seis muestra una ganancia estimada de $2.62 por unidad al reponer ingredientes con los últimos precios. La cotización guardada mantiene sus $2.80 originales. Al cotizar se identifica el precio antiguo de la receta y se ofrecen los actuales.

La migración local `1798254915201_business-item-icons` añade una clave de ilustración opcional a cada oferta y versión de producto. Se comprobó en una transacción de prueba que volver al modo automático conserva la selección de la versión previa. El selector reutiliza los archivos de la app. La exportación Android de Expo creció 15 496 bytes frente a la anterior.

### Catálogo ampliado de ilustraciones

El catálogo pasó de 30 a 102 ilustraciones en 11 categorías. En el emulador Android local, al escribir [«Vestido de fiesta»](registro-vestido.png), el formulario sugirió un vestido y el selector mostró primero [Moda](ilustraciones-moda.png). Al cambiar a «Empanadas de pollo» se priorizaron la empanada y [Comidas](ilustraciones-comidas.png). Buscar «sanduche» dentro de esa categoría encontró el sándwich.

Desliza la fila de categorías para ver más opciones. «Todos» muestra inicialmente hasta 15 resultados y permite añadir 15 por vez con «Ver más». Las 72 imágenes nuevas son WebP transparentes de 180 × 180 px incluidas en la aplicación. La selección por nombre sigue siendo local y se puede corregir con el lápiz.

Pasaron 235 pruebas móviles, TypeScript, lint y la exportación Android de Expo. La exportación aumentó 846 679 bytes frente a la anterior. No se modificó el esquema de datos en esta ampliación.

### Ficha de receta, etapas y simulación

En el [listado](ficha-listado.png), abre «Ver ficha y costos» para consultar una versión concreta. El [detalle de ingredientes](ficha-ingredientes.png) muestra cantidades útiles, unidades, proveedor y merma. El selector de Android permitió recortar un JPEG de prueba de la ilustración del brownie y guardarlo con la segunda versión. La [foto de la ficha](ficha-foto.png) se muestra completa. Se comprobó también en PostgreSQL local que una nueva versión puede conservar o retirar la foto sin cambiar las anteriores.

El [editor de etapas](ficha-editor.png) admite hasta 30 instrucciones. Al desglosar tiempos existentes, conserva los minutos de trabajo y espera como punto de partida. Si no se usan etapas, siguen disponibles los totales y la preparación en texto libre. En [Preparación](ficha-etapas.png) se verificaron 10 y 15 minutos de trabajo, 40 de espera y 5 de trabajo final. Solo los 30 minutos activos generan mano de obra.

En [Costos](ficha-costos.png), una tanda de 12 brownies tiene $6.36 de ingredientes, $3 de trabajo y $0.75 de otros costos. La tanda cuesta $10.11. El promedio de $0.8425 se muestra redondeado a $0.84. Para cubrir costos hacen falta $0.85 por porción. Vender las 12 porciones a $1.50 deja $7.89 y un margen del 43.8 %. El simulador usa los precios de la versión guardada, incluye merma y tandas completas de subrecetas, supone que se vende toda la tanda y excluye el empaque del producto.

Se aplicó únicamente en PostgreSQL local la migración `1798256119972_business-recipe-details`. La pasarela móvil permite consultar foto y costo por identificador de receta dentro del negocio autenticado. Se verificaron las rutas de lectura y el rechazo de identificadores inválidos, rutas adicionales y métodos de escritura.

### Simulador de venta por porción

En Recetas, abre «Ver ficha y costos» y selecciona Costos. El simulador parte de una tanda, sin descuento y con una meta editable del 30 % de margen sobre la venta. Acepta de 1 a 10 000 porciones, precios de lista hasta $100 000 con dos decimales y porcentajes enteros de 0 a 99. No guarda precios ni crea pedidos.

El costo incluye las tandas completas de la receta y sus subrecetas, con los precios de la versión elegida y sin empaque. Solo se contabilizan ingresos por las porciones vendidas. El precio después del descuento se redondea al centavo por porción antes de calcular la venta y el margen. Las sugerencias indican el precio de lista mínimo para cubrir costos o alcanzar el margen elegido.

En Casa Miel se probaron 13 brownies de una receta de 12 por tanda. Se necesitan dos tandas que cuestan $20.22 en total y sobran 11 porciones.

| Prueba en Android | Lista | Descuento | Cobro por porción | Venta | Resultado | Margen |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Precio inicial](simulador-descuento.png) | $1.50 | 10 % | $1.35 | $17.55 | −$2.67 | −15.2 % |
| [Precio sugerido](simulador-meta.png) | $2.48 | 10 % | $2.23 | $28.99 | $8.77 | 30.3 % |

«Volver a $1.50» recuperó el escenario inicial. «Restablecer simulación» devuelve los campos a sus valores predeterminados. El cambio de precio, descuento o margen se calcula en el teléfono. La consulta de costo al servidor se reutiliza mientras se mantenga el número de tandas.

### Del simulador a la cotización y al pedido

1. En Costos, introduce un precio y pulsa «Preparar cotización». Solo se ofrecen productos vigentes vinculados a esa versión exacta de la receta. Si hay varias opciones, elige una presentación. Para vender 12 porciones se pueden cotizar dos cajas de seis. Para vender 13, esa caja queda descartada. Puedes [registrar un producto por porción](venta-simulada-producto.png) con nombre y precio de lista precargados.
2. [Revisa el empaque](venta-simulada-empaque.png). En Casa Miel, 13 brownies a $2.48 de lista con un 10 % de descuento se cobran a $2.23 cada uno. Con $0.15 de empaque por brownie, el costo aumenta de $20.22 a $22.17 y el margen baja al 23.5 %.
3. [Prueba el ajuste para esta venta](venta-simulada-ajuste.png). La lista de $2.71 con el mismo descuento deja un precio de $2.44 por porción, un total de $31.72 y una ganancia estimada de $9.55. El margen llega al 30.1 %. El precio de catálogo sigue en $2.48. El [desglose guardado](venta-simulada-desglose.png) conserva los valores de la venta.
4. «Guardar y continuar al pedido» abre la cotización recién guardada por su identificador. Elige cliente y entrega antes de [confirmar la reserva](venta-simulada-pedido.png). Se verificó en PostgreSQL local el pedido de prueba del 29 de diciembre, de 13:40 a 16:00, sin cobros.
5. «Solo guardar cotización» permite volver después. Se comprobó con una segunda [cotización de 12 porciones](venta-simulada-cotizaciones.png) a $1.80, sin descuento, sin pedido y con $9.69 de ganancia estimada.

El servidor valida receta, ofertas y precio final por presentación. El descuento se aplica una vez por porción antes de agrupar. Los datos de simulación se guardan en la instantánea de la cotización. No se requiere migración.

### Revisión visual de Mi negocio en Android

En [Revisar cotización](diseno-revision.png), el producto encabeza la pantalla. La ganancia, el margen y la meta comparten el mismo resumen que el simulador y la cotización guardada. La marca dorada indica la meta sobre una escala del 0 al 100 %. Las pérdidas también se identifican con texto. La venta y el costo se leen en filas con importes alineados.

Con los 13 brownies de Casa Miel se probó el cambio de $2.48 a [$2.71 de lista](diseno-ajuste.png) y la vuelta al valor inicial. El [listado de cotizaciones](diseno-cotizaciones.png) muestra venta, costo y ganancia sin recuadros interiores. Se abrió el [formulario de pedido](diseno-pedido.png) y se seleccionó un cliente sin guardar. Se verificaron el listado y el [detalle guardado con letra al 130 %](diseno-letra-grande.png) y se restableció la escala original.

Los campos de Mi negocio comparten tamaño, borde de foco y formato de números. Las opciones largas se muestran en filas. La selección única ya elegida se presenta como texto. El cambio se limita a la interfaz móvil.

## Agenda de Mi negocio · 26 de diciembre

Se probó el componente del [inicio](agenda-inicio.png) en un emulador Android con una vista previa aislada y datos ficticios de Casa Miel. El escenario tiene tres ventas abiertas con $64.50 pendientes. [Hoy](agenda-hoy.png) hay dos entregas por $38.50 y [mañana](agenda-manana-130.png) una por $26.00. La foto de mañana muestra texto al 130 %. Se restauró la escala al terminar.

Cada preparación abre su línea de pedido. La entrega de una venta conjunta reúne todas las líneas abiertas y descuenta anticipos. Al vencer una entrega se muestra una sola acción para revisarla. La agenda usa la hora de Ecuador continental y conserva los pendientes de días anteriores. La [lista de compras](agenda-compras.png) corresponde a la fecha seleccionada y considera el inventario y las compras previstas anteriores. Se verificó la copia al portapapeles sin precios ni nombres de clientes.

La vista de prueba registró la acción al pulsar una fila. No se completaron ventas ni se modificaron existencias. Pasaron 284 pruebas móviles, TypeScript, lint y la exportación local de Expo para Android. Queda pendiente probar el recorrido con la sesión y la API en un teléfono físico.

## Compras y proveedores · 26 de diciembre

En un emulador Android, la [vista de compras](compras-plan.png) de Casa Miel mostró un faltante de 460 g de cacao tras descontar 100 g disponibles. La [comparación](compras-proveedores.png) ordenó los paquetes por desembolso. Dos paquetes de 250 g costaban $4,30 y uno de 500 g costaba $4,60. Ambas opciones dejaban 40 g. El paquete de 1 kg tenía el precio por kilo más bajo, pero exigía pagar $8,10.

El [registro](compras-registro.png) conservó la oferta del pedido y propuso el último precio de esa presentación. La vista aislada usó datos ficticios y llegó hasta el diálogo de confirmación. El registro y el consumo de lotes se probaron por separado con PostgreSQL local desechable.

Pasaron 286 pruebas móviles, 28 unitarias de negocio y 5 de integración con PostgreSQL, junto con TypeScript, lint y la exportación Android. Para la base temporal se compilaron las migraciones con tsconfig.migrations.json antes de aplicar los archivos JavaScript.

## Proveedores · 26 de diciembre

En el emulador Android se abrió la ficha de Andes, se recorrieron [Pedido](proveedor-pedido.png), [Compras](proveedor-compras.png) y [Contacto](proveedor-contacto.png) y se abrió el formulario de edición. La vista aislada usó datos y respuestas simuladas. La solicitud se genera por fecha y proveedor a partir de los faltantes. Copiarla no reserva existencias ni registra envíos.

En PostgreSQL desechable se probaron la revisión de la ficha, el aislamiento entre negocios, la paginación de 21 compras, los rechazos por nombre, unidad y falta de confirmación y la procedencia de un lote de sustitución. El lote completo queda disponible para las recetas de la oferta original. Su costo corresponde al pago registrado al proveedor real. La equivalencia se confirma manualmente.

La migración 1798330000000_business-suppliers.ts añade contactos por negocio y nombre de proveedor en minúsculas, un índice de historial y el identificador opcional de la oferta comprada. Se aplicó únicamente en la base de pruebas temporal.

## Órdenes de compra · 26 de diciembre

Desde Compras se puede crear una orden para un faltante. En Proveedores se pueden crear órdenes manuales y revisar las abiertas y las últimas 50 registradas. Cada orden corresponde a una oferta y admite entregas parciales. Solo puede haber una orden abierta por oferta. Guardarla no envía un mensaje al proveedor.

El [seguimiento](orden-seguimiento.png) muestra un paquete recibido de cuatro y una entrega atrasada. En la [recepción parcial](orden-recepcion.png) se introdujeron dos paquetes por $9,20 con un pago de $5. La [confirmación](orden-confirmacion.png) mostró $4,20 de deuda adicional. La prueba en el emulador Android utilizó datos simulados y terminó antes de confirmar.

En una base temporal PostgreSQL, dos recepciones simultáneas de la misma entrega generaron un solo lote y una sola cuenta. Se verificaron la cancelación del remanente, el abono posterior y la recepción total al contado. La cuenta ligada a inventario no vuelve a sumarse como gasto en el cierre. La previsión semanal reserva el importe de las órdenes por recibir al precio de la oferta sin volver a reservar los mismos paquetes por los pedidos de producción.

La migración 1798330100000_supply-orders.ts crea las órdenes y vincula las cuentas a sus entregas. Se aplicó únicamente a la base temporal.

## Caducidad y reposición · 26 de diciembre

Con datos ficticios en Android, la vista de [lotes](inventario-caducidad.png) separó una harina vencida de $0,34 del cacao disponible de $1,10. La harina siguió visible para registrar su baja. En [Reponer](inventario-reposicion.png), 600 g confirmados, una media semanal de 700 g, una [reserva](inventario-minimo.png) de 250 g y 120 g aprovechables dieron una necesidad de 830 g. La orden se abrió con dos paquetes de 500 g. No se guardó desde el emulador.

La fecha opcional se registra al comprar o recibir insumos. El lote se considera vigente hasta terminar el día indicado en Guayaquil. Producción usa primero los lotes vigentes que caducan antes y después los que no tienen fecha. Los lotes antiguos conservan su fecha sin definir. La reserva se configura por oferta exacta y no impide consumirla.

Para proyectar siete días, SOMA usa el mayor entre los pedidos pendientes y el consumo semanal medio de pedidos entregados durante 28 días. Descuenta los lotes utilizables por fecha y los paquetes pendientes de entrega dentro del período. Avisa si la entrega llega después del primer faltante. Historial muestra el costo de bajas registradas en los últimos 28 días.

La migración 1798330200000_business-stock-alerts.ts se aplicó únicamente en PostgreSQL temporal. Se probaron el aislamiento por negocio, cambios simultáneos de mínimo, fechas inválidas, orden de caducidad, consumo bloqueado para lotes vencidos y vigencia durante el día de caducidad.

## Presencia digital · 26 de diciembre

La [galería Android](plantillas-apk.png) permite elegir [Miel](plantilla-miel.png), [Bosque](plantilla-bosque.png), [Ébano](plantilla-ebano.png), [Lino](plantilla-lino.png), [Brasa](plantilla-brasa.png) o [Estudio](plantilla-estudio.png). En el emulador se probó el selector con datos ficticios. El enlace abrió Chrome, donde apareció su configuración inicial. Las páginas se comprobaron por separado en Chrome de escritorio con emulación de tamaños de pantalla.

Las tiendas de ejemplo en /catalogo/vista/[theme] solo se habilitan con SOMA_LOCAL_CATALOG=1 y usan copias de ilustraciones de mobile/assets/items. No incluyen datos de negocios. Las miniaturas de la APK son capturas comprimidas de estas páginas. Para el catálogo activo se mantiene el control local del código. El parámetro vista cambia únicamente la plantilla sin enviar datos del borrador. En las dos vistas previas se ocultan los campos de contacto y se bloquea el envío.

Se comprobaron los filtros, el carrito y la presentación sin fotos con nombres largos. Se corrigió el desbordamiento en el encabezado del carrito y se comprobó su ancho a 320, 360, 390, 768 y 1280 píxeles en los seis diseños. La migración 1798330300000_catalog-themes.ts se probó en PostgreSQL temporal guardando y leyendo los seis valores. La reversión exige que solo se usen las dos plantillas originales.

### Editor de presencia digital · 26 de diciembre de 2026

En el emulador Pixel 7, con datos simulados, se revisaron la [navegación del editor](editor-web.png), la sección Marca y la [edición del precio](ficha-web.png). El precio original de $3,20 sigue visible como referencia al escribir $4,50. Se corrigió un espacio suelto que generaba un aviso de React Native.

En Chrome local se probaron las ocho plantillas con datos simulados, nombres largos, portada móvil y portada de computadora en anchos de 320, 390, 768 y 1280 píxeles. Se verificaron la selección de imagen, los filtros, el carrito y el ancho del documento. Se guardaron ejemplos de [Costa](plantilla-costa.png), [Tinta en móvil](plantilla-tinta.png) y [Tinta en computadora](tinta-escritorio.png).

Las pruebas de PostgreSQL se hicieron por separado en una base temporal. Una imagen se guarda al subirla y queda privada hasta que se vincula a una tienda activa. Cada negocio admite 128 imágenes web. Con la biblioteca multimedia, las imágenes sin vínculo permanecen disponibles hasta su eliminación manual.

### Borrador en vivo en la APK

Con una tienda inactiva simulada en Pixel 7 se probó el cambio de Miel a Bosque, la visualización de fotos web y el paso de [378 píxeles](borrador-movil.png) a [1280 píxeles](borrador-pc.png) y de vuelta. Un croissant en el carrito pasó de $4,50 a $4,95 al editar su precio sin guardar. La ficha y el total coincidieron. El carrito de prueba no ofrecía envío de pedidos.

La ruta local `/catalogo/borrador` carga una página vacía. La APK le entrega los campos de presentación en memoria, sin credenciales ni parámetros en la URL. La edición reutiliza la carga privada de imágenes del catálogo. La vista usa miniaturas de portadas y fotos web, y solicita las fotos originales de productos visibles bajo la sesión de la APK cuando corresponde.

### Identidad y logotipo del catálogo

Se seleccionó el PNG horizontal de SOMA desde la galería del emulador como ejemplo de [marca](logo-marca.png). Se revisó el [borrador](logo-tienda.png) en móvil y computadora sin activar la tienda. La carga usa el archivo original para conservar el canal alfa. El servidor almacena una versión WebP que cabe en 384 × 384 píxeles. En PostgreSQL se verificó por separado que un PNG transparente de 640 × 160 se guarda como WebP de 384 × 96 con transparencia y que el otro negocio no recibe ese logo.

### Biblioteca multimedia

En el emulador Pixel 7 con datos simulados se comprobó la [galería](media-biblioteca.png), el [filtro de favoritas](media-favoritas.png) y la [reutilización de una portada como logotipo](media-elegir.png). La pantalla de detalle ocultó la opción de borrar un recurso en uso. En PostgreSQL temporal se verificaron el aislamiento por negocio, la búsqueda por nombre, los favoritos, dos páginas de promociones, la copia del logotipo anterior y la protección de recursos en una tienda pausada.

### Secciones de la tienda

Se probó añadir y retirar un carrusel con confirmación en el [editor Android](secciones-editor.png) con datos simulados. En Chrome se presentaron las cuatro secciones en las ocho plantillas a 320, 390, 768 y 1280 píxeles. Se verificaron el ancho del documento, las flechas del carrusel y el salto de un destacado a la ficha. Ejemplos de [móvil](secciones-movil.png) y [computadora](secciones-pc.png).

En PostgreSQL temporal se rechazaron las referencias ajenas y los carruseles incompletos. Una campaña publicada protegió la imagen frente al borrado. Tras retirar la sección, la imagen dejó de ser accesible desde la tienda y permaneció en la biblioteca. Se conservaron las fichas con sus precios.

### Promociones

En el emulador Pixel 7 con un producto ficticio se revisó el [editor](oferta-editor.png), la selección de fichas y los campos de cupón. Chrome mostró un ahorro de $1,10 sobre $5,50 con las tres modalidades al 20 %. En la [simulación](oferta-carrito.png) se comprobó un ancho de 390 píxeles.

En PostgreSQL temporal se contrastaron el costo unitario de $3,60 y la oferta de $4,80 con márgenes mínimos del 20 % y del 30 %. El segundo se rechazó. También se probaron códigos inválidos, cantidades desiguales en combos, solicitudes individuales y reintentos con importes distintos. La vigencia se comprobó en pruebas unitarias para la medianoche en Ecuador continental.

### Métricas del catálogo

En el emulador Pixel 7 se revisaron la [conversión y los pedidos](metricas.png) y el [detalle de fichas y promociones](metricas-productos.png). Los datos son simulados. De 240 visitas, 42 enviaron al menos una solicitud, lo que equivale al 17,5 %.

En Chrome con una API local simulada, la prueba de plantilla no generó eventos. La tienda emitió la apertura, la visualización de dos fichas y la incorporación de una al carrito con el mismo identificador. Se probaron el envío agrupado y la deduplicación. En PostgreSQL temporal se comprobaron el aislamiento por negocio, la diferencia entre 7 y 30 días, los reintentos, el descuento al confirmar una venta y la cancelación parcial de un carrito. El total de una venta de $8,90 con $0,51 de descuento fue $8,39.

### Compartir la tienda

El 26 de diciembre se probó el panel de Casa Miel en el Pixel 7 con datos simulados y el servidor Next local. La [tarjeta](compartir-tienda.png) y el [QR centrado](qr-tienda.png) se leen desde las capturas con ZBar. Ambos devuelven `http://localhost:3037/catalogo/casa-miel`. Android abrió el selector de aplicaciones con el PNG y con el mensaje. Se cancelaron ambos envíos. No se probó la recepción en WhatsApp.

### Tarjetas para redes

En el Pixel 7 con Casa Miel simulada se probaron los tres formatos, la inversión, el cambio de estilo y la [ampliación](tarjeta-ampliada.png). El selector de Android mostró el archivo vertical de Noche. Se canceló el envío. ZBar leyó el mismo enlace de la tienda en las 18 combinaciones generadas por Next y en la captura ampliada. Las pruebas de PostgreSQL cubren el aislamiento de la foto entre negocios, la protección contra borrado mientras se usa y el bloqueo al pausar.

### Estudio de publicaciones

El 26 de diciembre se probó Casa Miel con un catálogo simulado, la compilación local de Next y el emulador Pixel 7. La [lista de productos](estudio-productos.png), el [anuncio de oferta](estudio-oferta.png) y la vista previa del enlace mostraron $2,00 al aplicar una rebaja automática del 20 % a $2,50. El selector de Android se abrió con la oferta vigente y se canceló el envío.

Se retiró la promoción en el servidor de prueba con la imagen aún en pantalla. La APK [bloqueó el envío](estudio-oferta-retirada.png) y la ruta de la imagen dejó de servirla. También se revisó una [novedad en formato historia](estudio-novedad.png). ZBar leyó 12 imágenes de prueba en horizontal, cuadrado e historia para una oferta, dos productos y una novedad. Los QR codificaron la dirección de la tienda con el identificador de la publicación y el ancla de la ficha cuando correspondía.

### Plantillas por actividad

Se probaron las [cuatro plantillas](plantillas-publicaciones.webp) con Casa Miel simulada e ilustraciones del catálogo de demostración de SOMA. En un Pixel 7 con Android 15 se abrió el [selector con miniaturas](selector-publicaciones.png) desde una pantalla desplazada. Al elegir [Gastronomía](anuncio-gastronomia.png), la vista volvió al inicio y mostró la foto y el precio completo. Se comprobó el descuento del 20 % sobre $2,50 y la [historia en estilo Noche con composición invertida](anuncio-historia.png).

ZBar leyó el enlace al producto y la plantilla en 36 PNG generados por Next localmente y en la captura de la historia ampliada a resolución del emulador. Para cada plantilla se comprobó la vista previa del enlace y se combinaron los tres formatos con Clásico, Noche invertido y Estudio. Las pruebas web incluyen nombres largos y productos sin foto. No se enviaron anuncios a redes sociales.

### Mejora fotográfica del anuncio

El 26 de diciembre se probó en el Pixel 7 con Casa Miel simulada y la ilustración de croissant incluida en el catálogo de ejemplo. Se compararon el [original](foto-antes.png) y el [resultado con Luminoso](foto-luminosa.png), se eligió [Fondo suave](foto-encuadre.png) y se revisaron los [ajustes manuales](foto-ajustes.png). Al aplicar los cambios, la vista previa de la publicación mostró el resultado y conservó el precio de $2,00 y la promoción del 20 %.

Se decodificó el QR de 15 PNG generados por Next, uno por combinación de plantilla y formato, con ajustes de luz, color y detalle. La comprobación usó zoom y desplazamiento en cuadrado y fondo suave en horizontal e historia. Las pruebas automatizadas incluyen imágenes sintéticas con brillo bajo y zonas de color para comprobar el encuadre. No se usaron fotos privadas ni se compartieron archivos fuera del entorno local.

### Fichas de la tienda y pedidos personalizados · 26 de diciembre de 2026

En **Mi página → Productos → Editar ficha web**, elige una foto principal y hasta cuatro vistas adicionales desde la biblioteca. [Mover al inicio](galeria-propietario.png) cambia el orden de las vistas adicionales. Quitar una foto de la ficha conserva el archivo en la biblioteca. Mostrar sin foto retira también la galería de la ficha.

Al pulsar la foto o el nombre se abre la ficha [en móvil](galeria-movil.png) o [en escritorio](galeria-escritorio.png). En el [carrito](carrito-indicaciones.png) cada producto admite 160 caracteres de indicaciones compartidas por todas sus unidades. La nota general y las indicaciones se guardan juntas en cada línea, con un máximo de 500 caracteres incluido el salto de línea. El propietario puede leerlas en la bandeja y en la revisión de la venta. Las indicaciones requieren confirmación del negocio y no modifican el precio.

La confirmación y el seguimiento permiten copiar el enlace privado. Cualquier persona con ese enlace puede ver los productos y su estado. No se incluyen las indicaciones ni los datos de contacto en el seguimiento.

Se revisaron ocho plantillas a 360 y 1440 px con datos de muestra, la galería del propietario en Android 15 con respuestas simuladas y los permisos, reintentos y pedidos en PostgreSQL local. Las capturas utilizan imágenes de demostración.
