# Mi negocio · Revisión de la experiencia en el teléfono

26 de diciembre de 2026 · SOMA local · Base de partida `0c7644c2`

La pregunta para cada pantalla fue qué tendría que saber una persona antes de poder completar la tarea. Se revisaron las rutas de la APK, las pruebas de negocio y el flujo de datos con la cuenta ficticia de Ana. La validación visual de esta iteración en el teléfono sigue pendiente. La [auditoría integral anterior](auditoria-integral-2026-12-26.md) conserva el contexto de los casos financieros.

## Recorrido y decisiones

| Momento | Riesgo para quien empieza | Resultado de esta revisión |
| --- | --- | --- |
| 1. Entrar y orientarse | Se necesita un ejemplo para entender la diferencia entre insumo, receta y producto. | Hay una cuenta poblada y cinco socios de prueba que originalmente empezaron sin negocio. Se conserva la guía de primera venta. |
| 2. Comprar y comparar proveedores | Pasar de kilos a gramos a mano facilita errores. | Sigue pendiente convertir la presentación de compra a la unidad de la receta desde el formulario. Las pruebas de base verifican separación de proveedores y conservación del costo histórico. |
| 3. Preparar una tanda | Las instrucciones quedaban detrás de los tiempos totales. Una receta larga mostraba todos los campos a la vez. | La preparación tiene su propio paso. Se puede abrir, resumir y mover cada instrucción. Solo los minutos activos generan costo laboral. |
| 4. Pagarse por el trabajo | Se pedía una tarifa por hora sin explicar cómo estimarla. | Se calcula a partir del sueldo deseado, días de producción y horas por día. También se puede reutilizar la tarifa de otra receta o ingresar un importe conocido. |
| 5. Estimar servicios | El importe de una factura doméstica completa puede inflar el costo. | Se reparte el gasto de luz del negocio por tandas o se estima el consumo de un equipo. El gas se reparte según el rendimiento de la recarga. Son estimaciones. No se lee la factura automáticamente. |
| 6. Crear un producto | Elegir el nombre de una receta no explicaba cuántas cajas se podían vender ni la ganancia. | Al elegir la receta se resumen sus tiempos y rendimiento. El simulador muestra producción, sobrantes, empaques, precio mínimo y resultado al vender los productos completos. |
| 7. Cotizar y tomar pedidos | El resultado previsto puede confundirse con dinero recibido. | Se probaron la conservación de la cotización, las reservas y las cancelaciones. La simulación de producto no crea pedidos ni mueve caja. |
| 8. Diseñar la página | El lienzo vacío y los controles de marca dificultaban empezar. | Vista privada con hasta tres productos reales del negocio. El usuario decide si los incorpora. Hay acceso directo a portada, logo, colores, móvil y computadora. El código de color es opcional. |
| 9. Editar la ficha de venta | El precio web, la foto de catálogo y la foto del producto pueden ser distintos. | Se puede abrir la vista ampliada desde la ficha. Hay que validar el recorte de fotos verticales y el retorno desde la galería en Android. |
| 10. Publicar y recibir consultas | Un borrador puede parecer ya publicado. | La muestra no activa el catálogo. Las pruebas separan los costos privados, los precios solicitados y la confirmación del pedido. Sigue pendiente guardar un borrador entre sesiones. |
| 11. Reponer y producir | Comprar, recibir existencias y pagar son acciones distintas. | Las pruebas verifican recepción única, abonos a crédito, deuda restante, lotes por caducidad y consumos concurrentes. Falta comprobar con una persona nueva si reconoce cada acción. |
| 12. Entregar, cobrar y revisar resultados | Se puede confundir venta, deuda y utilidad. | Se probaron abonos concurrentes y separación entre caja, crédito y resultado. No se crearon saldos ni pedidos ficticios en la cuenta del teléfono. |

## Prueba propuesta en Android

1. Entrar como Ana en SOMA local y abrir **Mi negocio → Recetas**. Revisar los cinco pasos de brownies. Mover un paso y volver a colocarlo sin guardar una nueva versión.
2. En **Tu trabajo y gastos**, probar la ayuda de cálculo. Con $600 al mes, 20 días y 5 horas al día, la hora vale $6. Media hora de trabajo cuesta $3. Con $12 de luz para 40 tandas y $3 de gas para 20 tandas, los servicios suman $0,45. Los ingredientes y el empaque se agregan por separado. Salir sin guardar para conservar los ejemplos.
3. En **Productos**, editar la caja de cuatro brownies. La receta guardada rinde 12 y cuesta $7,94. Tres empaques de $0,65 llevan el costo a $9,89. Vender tres cajas a $10,50 da $31,50 y deja $21,61 antes de otros gastos. Cambiar a cinco por caja y comprobar que aparecen dos porciones sobrantes.
4. En **Presencia digital**, comparar la vista móvil y la de computadora. Elegir productos, cambiar la portada, probar el logo y revisar el precio de una ficha. Comprobar que el cambio en el borrador se ve sin activar la página.
5. Con texto grande, revisar que se lean los precios, se pueda cerrar el teclado y siga siendo evidente cómo volver a la edición. Comprobar que al descartar no se modifica lo publicado. Los archivos que se suben a la biblioteca permanecen en ella.

## Datos y límites

El script `backend/scripts/seed-phone-workshop.ts` está limitado a PostgreSQL local, base `soma_phone_25`, y al titular ficticio de la prueba. Reutiliza la harina existente. Se ejecutó varias veces y se verificaron tres recetas y seis productos con ilustraciones a través de la API móvil. No publica ni registra ingresos. Los datos de la calculadora se conservan en la edición actual. La receta guarda la tarifa y el total de gastos por tanda. El siguiente paso es conservar el desglose editable por negocio, con opción de revisarlo al cambiar una factura.

Se ejecutaron 350 pruebas móviles, 34 unitarias del servidor de negocio, 12 de integración de negocio con PostgreSQL aislado y 154 de catálogo y acceso móvil en la web. Los resultados automatizados no miden la facilidad de uso en un teléfono.

## Segunda revisión · De la receta al pedido

El recorrido de primera venta muestra los pasos completados y el siguiente. Si todavía faltan insumos, se puede empezar directamente con una receta. El precio de un insumo nuevo queda guardado de inmediato y se puede reutilizar aunque se descarte la receta. No genera existencias ni movimientos de caja.

1. En **Recetas**, elige **Nueva receta**. Escribe cuánto rinde una tanda. Añade ingredientes o registra el que falte sin abandonar el borrador. Una bolsa de 1 kg equivale a 1000 g. El precio corresponde a la bolsa completa.
2. En la revisión de una receta sin subrecetas se calcula el costo de la tanda y el mínimo por porción antes del empaque. Si hay subrecetas, usa el simulador tras guardar para calcular las tandas compartidas.
3. **Guardar y crear producto** conserva la receta y abre un producto con su nombre y vínculo. Selecciona la presentación, revisa el empaque y prueba el precio sugerido si quieres un margen del 30 %. Antes de guardar puedes cambiar el nombre para que el comprador distinga una caja de la unidad.
4. **Guardar y cotizar** abre el producto recién creado con su precio de venta. Introduce cuántos productos te piden. Cambia los proveedores, el margen y el tiempo solo si hace falta. **Revisar costo y ganancia** calcula sin registrar la cotización. Al guardarla puedes seguir al pedido, que aún requiere cliente, entrega y confirmación.
5. Para practicar sin guardar, usa **Simular cuánto cobrar** en la receta. Con brownies a $2,75 por porción, compara 13 con 12. Sin empaque, la primera opción produce dos tandas y deja 11 porciones sin vender. La segunda produce una tanda y mejora el resultado en $5,19. Al cotizar se incorpora el empaque de la presentación elegida.

En la base del teléfono se verificaron por API las tres recetas de ejemplo y las seis presentaciones. Se compararon una tanda y una unidad de venta adicional por presentación, con doce cálculos sin guardar. Las ganancias de una tanda completa coincidieron con los cálculos móviles. Esta comprobación no sustituye recorrer el formulario en Android.

### Costos habituales y presentaciones

Desde **Mi negocio** o **Recetas**, entra en **Mis costos habituales**. Puedes guardar solo los gastos que conozcas. Si desconoces tu tarifa, elige **Calcularla** y escribe tu meta mensual, los días de producción y las horas diarias. Para el agua y la luz usa el gasto del negocio y las tandas del mismo período. Para el gas indica cuánto cuesta una recarga y cuántas tandas dura.

La cuenta de prueba local tiene una tarifa de $4,50 por hora y $0,35 por tanda en servicios. La luz aporta $0,15, el agua $0,05 y el gas $0,15. Una receta con 30 minutos de trabajo suma $2,60 antes de ingredientes y empaque. Puedes ajustar estos valores para una receta sin cambiar los del negocio. Las versiones anteriores conservan la tarifa y el total de gastos guardados.

En **Productos → Nuevo producto**, busca una receta o el nombre de una presentación. Pulsa **Usar esta receta** para elegir tamaño y precio, o toca una presentación para copiar sus datos y darle un nombre distinto. El selector agrupa los productos actuales por versión exacta de receta. Los que aún usan versiones anteriores se pueden consultar desde **Productos**.

### Primera venta de panadería en Android

Prueba local con ingredientes y productos ya registrados. Se descartaron los borradores del recorrido y se volvió al inicio de Mi negocio.

| Paso | Qué necesita decidir la persona | Qué cambió |
| --- | --- | --- |
| Inicio | Qué registrar primero | La guía habla de ingredientes y explica qué datos buscar en el paquete. |
| Receta | Cuántas piezas salen y qué usa | Un botón inicia la lista vacía. La pérdida al preparar un ingrediente se abre a petición. |
| Preparación | Cuánto trabaja y cuánto espera | Los minutos se pueden introducir directamente. Escribir instrucciones sigue siendo opcional. |
| Costos | Cuánto suma el trabajo | Si hay costos habituales suficientes, el paso muestra el cálculo y permite ajustarlo. La revisión agrupa los controles de corrección. |
| Producto | Cuántas porciones lleva | Los tamaños habituales se eligen una vez. Otra cantidad abre la entrada manual. Se avisa si hay una presentación del mismo tamaño y versión. |
| Simulación | Qué precio probar | El precio sugerido aparece junto al campo vacío. La simulación de la receta excluye empaque. |
| Cotización | Cuánto quedaría por esa venta | El resumen y las acciones aparecen antes de abrir los gráficos y compras. La palabra caja se reconoce por el nombre del producto. |
| Pedido | Cómo empezar sin cotización | La primera pantalla ofrece un paso según los registros disponibles. Al programar, se aclara el tiempo extra para empacar o transportar. |

Se probó un borrador de 12 porciones con 500 g de harina, 30 min de trabajo y 45 min de espera. La tarifa del teléfono era $4,17/h. El cálculo dio $2,75 de harina, $2,09 de trabajo y $0,35 de servicios. El mínimo para cubrir $5,19 al vender las 12 piezas fue $0,44 por pieza antes del empaque.

En otro ejercicio, una caja de cuatro brownies a $10,50 dejó $1,91 si las ocho porciones restantes no se vendían. Al vender tres cajas, la producción siguió en $7,94 y el empaque pasó a $1,95. La ganancia estimada fue $21,61 sobre una venta de $31,50.

[Cantidad en cajas](primer-pedido-cajas.png) · [Resumen antes de elegir cliente](primer-pedido-ganancia.png)

El recorrido en el teléfono llegó hasta la revisión previa a guardar. El alta desde una cuenta vacía, la confirmación, el cobro y la cancelación requieren otra prueba manual con una cuenta desechable. Las pruebas de PostgreSQL cubren reservas, saldos y cancelación.

### De la compra al consumo en panadería

| Situación | Acción | Qué cambia |
| --- | --- | --- |
| Consulté cuánto cuesta la harina | En **Insumos**, guardar el precio del paquete | Queda una referencia para calcular recetas. Las existencias y la caja siguen iguales. |
| Pedí harina para otro día | En **Compras**, abrir **Proveedores, órdenes y precios** y crear una orden | Queda pendiente de recepción. SOMA no envía mensajes al proveedor. |
| Llegó la harina de esa orden | Abrir la orden y registrar solo los paquetes recibidos | Se suma lo recibido y se registra el pago o la deuda. El resto de la orden sigue pendiente. |
| Compré directamente en la tienda | Usar **Registrar compra** desde **Compras** o **Inventario** | Es la misma entrada en ambos lugares. Registrar cada ingrediente una vez, con su propio importe. |
| Quiero comprobar cuánto queda | Abrir **Inventario** y desplegar los lotes del ingrediente | Se ven cantidad, valor y caducidad. Se excluyen del disponible los lotes vencidos. Una preparación se cuenta en porciones. |
| Voy a hornear | Revisar el consumo y confirmar el inicio de la preparación | Se descuentan ingredientes y porciones reutilizadas. Una simulación o cotización deja intactas las existencias. |

En Android se probaron dos paquetes de harina de 1000 g a $5,50. Al contado la revisión mostró $11 de salida de caja y $0 de deuda. A crédito mostró $0 de salida y $11 por pagar el 30/12/2026. En ambos casos se proyectaron 2000 g disponibles. Se salió antes de confirmar para conservar los datos de la cuenta. [Ver la revisión a crédito](compra-harina-credito.png).

Una factura con varios ingredientes requiere una entrada por ingrediente. La compra registra el costo real del lote y conserva la referencia usada por las recetas. El inventario mantiene separados los registros de precio de cada presentación. Los sustitutos aceptados cuentan para la presentación de destino y conservan el origen del lote.

Se comprobaron en PostgreSQL local la recepción parcial, el rechazo de una recepción duplicada, los abonos y la cancelación del resto de una orden. En móvil se probaron las cantidades por oferta, la caducidad y el consumo de un mismo ingrediente en varias etapas.
