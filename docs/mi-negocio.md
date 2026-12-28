# SOMA · Mi negocio

[Auditoría de confirmaciones y pasos repetidos · 27 de diciembre de 2026](mi-negocio/auditoria-confirmaciones.md)

[Auditoría integral de Mi negocio · 26 de diciembre de 2026](mi-negocio/auditoria-integral-2026-12-26.md)

[Auditoría de experiencia en la APK, recorridos y mediciones](mi-negocio/auditoria-android.md)

Propuesta local del 25 de diciembre de 2026. [Abrir la maqueta](maquetas/mi-negocio.html) en el navegador. Los datos son ficticios. La maqueta explora tres momentos del flujo y descarta los cambios al recargar.

## La decisión que debe resolver SOMA

«Me piden 13 brownies para dentro de dos horas. ¿Qué precio doy y cuándo puedo entregar?»

En Casa Miel cada tanda produce 12 unidades. Cuesta $10 antes de empacar, incluidos $3 por media hora de trabajo. Horno y enfriado suman 40 minutos. Se empaca cada unidad vendida por $0,20. El ejemplo supone tandas enteras en serie, sin ventas futuras garantizadas, comisiones ni reparto.

| Pedido a $1,50 | Tiempo | Costo | Venta | Resultado estimado | Precio para 30 % de margen |
|---|---:|---:|---:|---:|---:|
| 12 | 70 min | $12,40 | $18,00 | +$5,60 | $1,48 |
| 13 | 140 min | $22,60 | $19,50 | −$3,10 | $2,49 |
| 24 | 140 min | $24,80 | $36,00 | +$11,20 | $1,48 |

La pantalla debe ofrecer alternativas concretas. Entregar 12 a tiempo, cotizar 13 a $2,49 con 20 minutos adicionales o reunir pedidos compatibles para aprovechar la segunda tanda. Subir el precio solo resuelve el margen. Antes de combinar pedidos se comprueban receta, alérgenos, frescura y plazos. Un sobrante aprovechable puede registrarse como existencia al producir. Nunca se presupone vendido.

## Qué hay hoy

- La rama de esta revisión y la referencia local de origin/dev coinciden en f2d0a5e, Android 0.9.0 (21). El trabajo local Revision llega a fb89a98, Android 0.9.1 (22). Usar esa línea como base al implementar, previa conciliación con los cambios que entren después. No se mezclaron ramas.
- Los cuatro cambios adicionales protegen comprobantes de cierres aprobados, aíslan paneles de gestión, revisan navegación y comprobantes e incorporan actualización obligatoria con sincronización previa. Cualquier cola comercial deberá integrarse en esa comprobación.
- En código, nombres de archivos históricos y las 77 tablas públicas de soma_local no se identificó una implementación de recetas, proveedores, productos o pedidos comerciales. store_review_access corresponde al acceso de revisión de la app. Los conceptos de gestión personal y actividades de grupos tienen otra finalidad.
- Se revisaron GUIA_DE_TRABAJO.md, docs/copia-local.md, el inventario del vault y los archivos locales de firma. Se comprobó el manifiesto y la firma del APK local, con el prefijo de certificado documentado. Esto no acredita publicación en Play ni ejecución en dispositivo.

## Entrada desde la APK

Activación voluntaria en Perfil → Mi negocio. Una vez activado, Inicio muestra una tarjeta compacta debajo del resumen de grupo con la próxima entrega y «Nuevo pedido». Se mantienen Inicio, Grupos, Finanzas y Perfil. Salir del negocio devuelve al origen. Si hay varios negocios se elige el activo y se muestra siempre el nombre. El acceso depende de la cuenta autenticada, nunca de «A mi cargo».

Dentro del negocio, un ejemplo de la primera pantalla sería

> **Casa Miel · Hoy**<br>
> 14:50 · Empezar brownies para retirar a las 16:00<br>
> 12 unidades · Anticipo $6 · Falta cobrar $12<br>
> **Ver preparación**　 **Nuevo pedido**
> El chocolate subió. Revisar 3 productos antes de volver a cotizar.

| Espacio | Lo que hace el dueño |
|---|---|
| Hoy | Revisa qué empezar, qué comprar, entregas y cobros pendientes. El importe vendido, el cobrado y el resultado se muestran por separado. |
| Pedidos | Cotiza desde un producto o encargo libre, consulta calendario y registra anticipos, producción, entrega y saldo. |
| Productos | Crea una ficha con foto, variantes, presentación y precio. Vincula una receta ahora o después, o registra costo de reventa. |
| Taller | Mantiene recetas, insumos, proveedores, compras y tiempos. Convierte un ensayo en producto sin volver a escribirlo. |

La vitrina parte de Productos. La configuración del negocio reúne moneda, zona horaria, valor del trabajo, recursos, horarios y permisos. El alta permite empezar por una receta o un producto sin crear proveedor ni página web. Mostrar «Costo incompleto» ante datos faltantes. Reservar el cero para un valor explícito.

Reutilizar mobile/src/brand.ts, member/PanelScreen.tsx, member/ui.tsx y el patrón de hojas de member/finance/kit.tsx. Títulos Bricolage, fondo papel, verde bosque y dorado para selección. Acciones con texto, importes legibles y confirmaciones con detalle. El menú de la maqueta sirve para recorrer el ejemplo.

## Del proveedor al precio

1. **Insumo.** Chocolate es una identidad con unidad base en gramos. Registrar ofertas por proveedor, presentación, precio, fecha, flete, descuentos, compra mínima y plazo. Separar cotización de compra efectiva. Comparar costo por unidad útil. $8/kg frente a $4,50/500 g equivale a $8 frente a $9 por kg. Para 300 g la diferencia es $0,30. Si falta efectivo, mostrar también el desembolso mínimo.
2. **Receta versionada.** Ingredientes, subrecetas sin ciclos, pasos, fotos internas, rendimiento vendible, recursos y duración activa o de espera. Permitir cantidad proporcional, tanda entera o media tanda validada. Convertir kg/g y L/ml. Exigir equivalencia específica para pasar de volumen a peso o de piezas a gramos. Registrar merma del insumo y rendimiento final sin descontar dos veces la misma pérdida.
3. **Producto.** Una receta puede generar unidades, cajas de seis y presentaciones con decoración. Cada variante define consumo, empaque, precio y disponibilidad. Una caja consume seis porciones y su propio empaque. Un producto combinado puede usar varias recetas. Conservar la versión que sirvió para cada cálculo.
4. **Viabilidad.** Mostrar costo de materiales, trabajo, energía, indirectos asignados, empaque, reparto y comisión. Separar reposición estimada para cotizar del costo real de los lotes consumidos. Informar precios antiguos, faltantes y margen por hora activa. Para valorar un lanzamiento, calcular unidades mensuales de equilibrio con gastos fijos divididos por contribución unitaria positiva, sin volver a descontar esos gastos. Contrastar con capacidad y demanda estimada.
5. **Cambio de precio.** Una nueva oferta genera una simulación de impacto sobre las variantes afectadas. El dueño revisa y aprueba qué cambiar, con vigencia. Mantener las cotizaciones emitidas hasta su vencimiento, los pedidos aceptados y las publicaciones anteriores.

Para un pedido uniforme con costo total C antes de comisión, cantidad q, comisión proporcional f y margen objetivo m sobre venta, el precio mínimo por unidad es C / [q × (1 − f − m)], redondeado hacia arriba al centavo. Si f + m alcanza 1, mostrar meta imposible. Calcular con precisión decimal, conservar costos fraccionarios y conciliar al centavo en el total. Un margen de 30 % sobre venta requiere dividir por 0,70. Con precios de venta mixtos se evalúa el pedido completo.

## De la cotización a la entrega

- **Borrador → enviado → aceptado o vencido.** Guardar cliente mínimo, canal, detalle, cantidades, retiro o entrega, fecha, precio y condiciones. Congelar el desglose al emitir. Antes de aceptar, recalcular disponibilidad y reservar capacidad e insumos en una sola transacción. Mostrar cualquier diferencia y pedir decisión explícita.
- **Confirmado → en preparación → listo → entregado.** Programar hacia atrás desde la entrega, con limpieza y traslado. Separar ocupación de persona y horno para permitir solapes seguros. Al iniciar, consumir reservas. Al terminar, anotar rendimiento real, desperdicio, minutos y sobrantes. Comparar lo estimado con lo ocurrido.
- **Cobro independiente.** Pendiente, parcial, pagado o reembolsado. Anticipos y devoluciones son movimientos trazables. Un pedido de $18 con $6 recibidos deja $12 por cobrar. Al cancelar se liberan reservas disponibles y se documentan consumos y devoluciones. Nunca borrar cobros ni crear ingresos personales automáticos.
- **Aprendizaje.** Tras varias tandas, mostrar qué productos dejan más por hora, cuáles pierden margen y dónde se desvía el rendimiento. Proponer ajustes al dueño con una muestra visible. El historial queda intacto.

## Fotos y páginas web

Desde la APK se elige portada, galería, texto, precios visibles, horarios y productos. Separar fotos de proceso, referencias privadas del cliente y material aprobado para publicar. Validar formato y tamaño, quitar metadatos de ubicación y crear miniaturas. Una foto de un pedido nunca pasa automáticamente a la vitrina.

| Plantilla | Experiencia del visitante |
|---|---|
| Pastelería por encargo | Galería, tamaños, sabores, fecha deseada y solicitud de presupuesto |
| Menú del día | Disponibilidad, hora de corte, porciones y franja de retiro |
| Catálogo de productos | Categorías, variantes, precio y lista de interés |

Next.js presenta una versión publicada con campos públicos permitidos y una vista previa privada. El visitante genera una solicitud pendiente. El dueño revisa precio y capacidad antes de confirmar. Evitar HTML arbitrario. Permitir retirar una ficha y volver a una versión anterior. Durante el piloto solo se verá en localhost y se simularán las solicitudes.

## Implementación propuesta y límites

- **Dominio independiente.** Módulo NestJS en backend/src/businesses con DTO, permisos por negocio y PostgreSQL. Reutilizar identidad y sesión. El propietario puede invitar a producción y ventas con permisos distintos. El administrador del grupo carece de acceso implícito. Un negocio puede cruzar diciembre sin heredar cycle_year.
- **Datos.** Primera entrega con negocios y miembros, insumos y ofertas históricas, recetas y versiones, componentes, pasos, productos y variantes, cotizaciones y líneas congeladas. Añadir pedidos, reservas, lotes, movimientos, fotos y publicaciones por etapas. Claves compuestas con business_id impiden referencias cruzadas. Migraciones aditivas, sin alterar cargos, pagos, intereses o cierres.
- **Contrato.** La app pide una simulación al backend y recibe desglose, versiones, advertencias y alternativas. Guardar la cotización conserva esas referencias. Si cambiaron antes de guardar, pedir revisión. Para confirmar, usar clave de idempotencia, bloqueo de recursos y control de versión. La web privada usa backendFetch. Compartir casos de prueba para que los cálculos coincidan entre clientes.
- **Sin conexión.** Consultar fichas cacheadas y guardar borradores por usuario y negocio. Marcar precios con fecha y estado de sincronización. Reservas, publicación y cobros definitivos requieren validación del servidor. Probar reintentos, cambio de cuenta y actualización con pendientes siguiendo mobile/src/offline/queue.ts y updateAccess.tsx. Nunca enviar una operación bajo otra sesión.
- **Pruebas locales.** Crear una base desechable soma_negocios_test con datos sintéticos en el Postgres portátil de 127.0.0.1:5433. Verificar destino antes de migrar. Mantener intacta soma_local. Usar API 3011, web 3010, Metro 8081 y SOMA local en SOMA_Pixel7 conforme a docs/copia-local.md. Bloquear integraciones externas y comprobar la URL efectiva. Evitar reset, real, firma de distribución y publicación.

## Orden de entrega

| Etapa | Prueba para darla por terminada |
|---|---|
| 1 · Costear y cotizar en Android | Crear Casa Miel desde cero, comparar dos ofertas, guardar receta y foto, crear una caja y una unidad, probar 12 y 13, cambiar proveedor y reabrir la cotización con su costo original. |
| 2 · Cumplir pedidos | Dos solicitudes concurrentes no reservan el mismo horno. Cancelar libera capacidad. Un anticipo reenviado se registra una sola vez. |
| 3 · Medir producción | Comprar, consumir, registrar merma y vender sobrantes sin duplicar el costo. Explicar la diferencia entre resultado previsto y real. |
| 4 · Abrir la vitrina local | Cambiar plantilla desde Android, previsualizar como visitante, recibir una solicitud y retirar el producto. Verificar que la respuesta pública excluya costos, clientes y fotos privadas. |

En cada etapa probar dos negocios y dos cuentas, pérdida de red y regresión de los flujos de ahorro. El primer piloto debe permitir que alguien cotice con sus propios tiempos y explique por qué acepta o renegocia un pedido antes de ampliar el alcance.

## Primer piloto implementado en local

[Productos en Android](mi-negocio/productos.png) · [Resultado de cotizar 13 unidades](mi-negocio/cotizacion.png)

La rama incorpora la línea móvil de 0.9.1 (22). El acceso está en **Perfil → Mi negocio** con una sesión de socio. Al crear el negocio aparece también en Inicio. La pantalla requiere conexión al servidor local. El administrador y la consulta de cuentas a cargo quedan fuera del módulo.

Para reproducir el piloto se usa Postgres portátil, una base separada llamada `soma_negocios_test` y las variables de conexión locales de [la copia de pruebas](copia-local.md). Usar el mismo destino para migraciones y backend. La migración `1798242605946_businesses.ts` añade cinco tablas. La siguiente, `1798243442689_business-versions.ts`, asigna una familia y versión inicial a cada receta y producto existentes y agrega la lista de subrecetas. Conserva las cotizaciones guardadas. La migración `1798244242613_business-orders.ts` añade clientes, pedidos y movimientos de cobro. Las pruebas de integración crean cuentas ficticias y las eliminan al terminar.

```bash
bash scripts/copia-local.sh db
cd backend
export DB_HOST=127.0.0.1 DB_PORT=5433 DB_NAME=soma_negocios_test DB_USER=soma
export DATABASE_URL=postgresql://soma@127.0.0.1:5433/soma_negocios_test
node_modules/.bin/tsc -p tsconfig.migrations.json
node_modules/.bin/node-pg-migrate up -m dist/migrations
TEST_DATABASE_URL="$DATABASE_URL" npm run test:e2e -- --runInBand business
```

La base debe existir antes de migrar. Para probar con el emulador, apuntar el backend a esa misma base, desactivar las salidas de mensajería según la guía local y usar la web como intermediaria. La app local necesita los módulos nativos de 0.9.1, incluido ExpoNetwork. La instalación de desarrollo necesita Metro. La sesión de prueba debe pertenecer a esta base.

### Recorrido de aceptación

1. Crear Casa Miel. En Insumos registrar Chocolate de Sierra a $8 por 1000 g, Chocolate de Valle a $4,50 por 500 g y Mezcla de Trigal a $3,60 por 500 g. Repetir el nombre y la unidad para agrupar ofertas.
2. En Recetas combinar 300 g del chocolate de Sierra y 500 g de mezcla. Indicar 12 porciones, 30 minutos activos a $6 por hora, 40 minutos de espera y $1 de otros costos.
3. Crear un producto con una porción a $1,50 y $0,20 de empaque. Probar también crear una caja de seis sin receta y vincularla después. La foto del producto es opcional, privada y se guarda como JPEG sin metadatos.
4. Cotizar 12 unidades y guardar. Probar 13 con 120 minutos disponibles. Verificar pérdida de $3,10 y faltante de 20 minutos. Cambiar a Valle y volver a calcular 12. Debe subir el costo de $12,40 a $12,70. La primera cotización sigue en $12,40.
5. Reabrir el desglose desde Cotizaciones. Verificar que apagar la red impide nuevas escrituras y que otra cuenta no muestra el negocio.

### Edición, subrecetas y compras

En **Recetas** o **Productos**, editar la ficha actual crea una nueva versión. «Ver versiones anteriores» recupera las fichas previas. Si dos personas parten de la misma versión, la segunda escritura se rechaza. La receta elegida por un producto sigue vigente hasta editar la ficha y seleccionar otra versión. El producto puede conservar, reemplazar o quitar su foto. Las versiones anteriores retienen la suya.

Cada ingrediente expresa la cantidad útil. Para obtener 300 g con una merma del 20 %, la preparación requiere 375 g. Si ya anotaste el peso bruto, deja la merma en cero. El rendimiento es el número de porciones vendibles al terminar la tanda.

En el editor, agregar una subreceta y anotar las porciones que requiere cada tanda. Si el montaje solo lleva subrecetas, quitar la fila vacía de ingredientes después de elegir la primera preparación. Cada subreceta conserva sus ofertas y su versión. Dos usos de la misma versión comparten las tandas necesarias. Se rechazan referencias cruzadas entre negocios y dependencias circulares. El orden de trabajo empieza por las preparaciones necesarias para las demás.

**Caso de prueba en Casa Miel.** La v2 de Brownies usa 20 % de merma en el chocolate. Una tanda de ocho coberturas requiere 100 g de chocolate, cinco minutos activos a $6 por hora y cinco de espera. Cada brownie decorado consume una porción de cada receta, un minuto adicional a $6 por hora y $0,20 de empaque.

| Vista en Android | Resultado para 12 brownies con cobertura |
|---|---|
| [Precio](mi-negocio/precio.png) | Costo $16,80. A $1,90 quedan $6. Con $2 se alcanza el 30 % de margen y quedan $7,20. |
| [Tandas](mi-negocio/tandas.png) | Una tanda de brownies, dos de cobertura y doce montajes. 52 minutos activos y 50 de espera. Sobran cuatro coberturas. |
| [Compras](mi-negocio/compras.png) | Los 375 g de chocolate y los 200 g de las coberturas comparten un paquete de 1 kg. Sumando la mezcla, comprar los insumos desde cero exige $11,60. |

La lista de compras agrupa por oferta, redondea a paquetes completos después de combinar los consumos y no incluye empaque, trabajo ni otros gastos. Se deriva de cada cotización sin reescribir los importes históricos.

### Clientes y pedidos en el piloto

En **Cotizaciones → Crear pedido**, elegir un cliente existente o darlo de alta con nombre y teléfono opcional. El cliente queda guardado al pulsar «Guardar cliente», incluso si después se abandona el pedido. Se puede buscar por nombre o teléfono en Clientes y consultar sus pedidos y saldo.

1. Indicar fecha, hora de Ecuador continental y minutos entre el final de la preparación y la entrega. La [confirmación del pedido](mi-negocio/confirmar-pedido.png) muestra la hora de inicio, la entrega y el importe congelado. Una cotización admite un solo pedido. Para repetir una venta se guarda otra cotización.
2. **Pedidos → Entregas** presenta los pedidos activos en orden de entrega. En **Taller** se agrupan por día de inicio de producción. Cada negocio tiene una sola franja de trabajo a la vez. Se incluyen los tiempos de espera y se rechazan inicios pasados. Si se solapan dos franjas, la app ofrece adelantar la nueva cuando encuentra un hueco dentro de las 24 horas previas a la entrega. El servidor vuelve a comprobar el horario dentro de una transacción con bloqueo por negocio.
3. Se puede reprogramar mientras el pedido está confirmado. Al iniciar la preparación, la reserva sigue vigente hasta marcar el pedido listo. Después se puede registrar la entrega aunque falte dinero por cobrar. **Saldos** incluye los pedidos entregados con deuda. **Historial** muestra entregas y cancelaciones.
4. El [detalle del pedido](mi-negocio/detalle-pedido.png) registra efectivo o transferencias ya realizados. Revisar el [anticipo y el saldo resultante](mi-negocio/anticipo.png) antes de confirmar. Cada movimiento tiene una secuencia por pedido. Reenviar la misma secuencia, importe y medio devuelve el movimiento ya registrado. Un contenido distinto en la misma posición exige actualizar. Los importes no pueden superar el saldo ni dejar el neto cobrado por debajo de cero. Las devoluciones se registran por separado y vuelven a abrir saldo. Para cancelar hay que devolver primero todo lo recibido. Una entrega finalizada no se puede cancelar.
5. [Compras del día](mi-negocio/compras-del-dia.png) suma necesidades de los pedidos confirmados que aún no han empezado, agrupadas por oferta y día de inicio. Cada etapa se redondea a la precisión de retiro y luego se agrupa por oferta para comprar paquetes completos. La captura muestra el caso sin existencias. La agenda descuenta los lotes disponibles y arrastra los remanentes de compras previstas en días anteriores. No modifica costos, no fusiona tandas entre pedidos y no registra una compra real.

**Prueba en Casa Miel.** El [26 de diciembre de 2026](mi-negocio/entregas.png) se programaron dos entregas ficticias. Para la venta de $18, la producción se reservó de 13:00 a 14:10. Para la de $24, de 14:18 a 16:00. Después del anticipo de $8 quedan $34 por cobrar. Ambas preparaciones requieren 875 g de chocolate y 1.000 g de mezcla. Comprando juntos se necesitan $15,20 en lugar de dos compras de $11,60 cada una.

### Inventario y producción real

En la base de pruebas local se aplicó la migración `1798244850713_business-inventory.ts`. Los pedidos que ya estaban en preparación pueden finalizarse con el flujo anterior. Las nuevas preparaciones requieren registrar consumos.

1. En [Inventario](mi-negocio/inventario.png) elige la oferta, los paquetes y el total pagado. Se crea un lote independiente. Los cambios de precio de compra dejan intactas las recetas y cotizaciones. Las bajas exigen cantidad y motivo. [Movimientos](mi-negocio/movimientos.png) muestra los últimos 50 registros.
2. En el pedido confirmado, abre **Iniciar preparación**. Comprueba la conservación de cada sobrante antes de seleccionarlo. Solo aparecen lotes de la misma revisión. El cálculo descuenta esas porciones y recalcula las tandas dependientes. En [consumo](mi-negocio/consumo.png) ajusta lo que vas a retirar, con hasta dos decimales en g y ml y unidades enteras. Se usa primero el lote más antiguo de cada oferta. El proveedor y la presentación tienen que coincidir con la oferta de la receta.
3. Confirmar consume los insumos en una sola transacción. Si faltan existencias o cambió la versión del inventario, revisa los movimientos y actualiza la pantalla. Cancelar después del retiro conserva los consumos. La agenda proyecta compras sin reservar insumos ni asumir reutilizaciones futuras.
4. En **Marcar listo** revisa minutos activos, extras, empaque y rendimiento por etapa. Indica cuántas porciones sobrantes conservar. El valor proporcional de esas porciones pasa a otro lote y se incorpora al costo del pedido que las consuma. El descarte permanece en el costo del pedido original. El [resultado sobre venta](mi-negocio/costo-real.png) compara el precio de venta con el costo real y se calcula independientemente del cobro.

**Prueba local con Casa Miel.** Se registraron $9 de chocolate y $7,20 de mezcla. El pedido de 12 brownies con cobertura consumió $8,78 en insumos. Sumando $5,20 de trabajo, $1 de extras y $2,40 de empaque y descontando $0,70 por cuatro porciones guardadas, el costo fue $16,68 frente a $16,80 estimados. La venta de $24 deja $7,32 de resultado y $16 por cobrar tras el anticipo. Quedan 425 g de chocolate, 500 g de mezcla y cuatro porciones de cobertura por un valor conjunto de $8,12.

### Resultados mensuales

En **Mi negocio → Resultados** se puede consultar un mes por vez. El informe usa la hora de Ecuador continental. La aplicación pide el resumen al servidor solo al abrir esta sección, cambiar de mes o actualizar los datos. El servidor usa el negocio de la sesión y consulta el historial completo, incluso cuando el movimiento ya salió de la lista de los 50 más recientes.

- [Ventas y productos](mi-negocio/resultados.png). Una venta entra en el mes en que se registra la entrega. El resultado suma ventas con costo conocido y resta su costo de producción. El margen se calcula sobre esas mismas ventas. Se agrupan las revisiones de un producto y se ordenan por resultado total. El informe identifica entregas sin costo y entregas anteriores sin fecha verificable. Los anticipos, cobros y devoluciones se agrupan por fecha de movimiento.
- [Precios de compra](mi-negocio/precios-mes.png). Para cada combinación de insumo, proveedor y unidad, se compara el último precio pagado en el mes con la compra anterior. Se normaliza por kilo, litro o unidad. Los nombres se comparan sin distinguir mayúsculas. Un cambio de nombre inicia otra serie.
- [Taller](mi-negocio/taller-mes.png). Las bajas y el costo conocido de cancelaciones se presentan por separado. Las porciones descartadas al cerrar una tanda ya están incluidas en su costo. La alerta de faltantes utiliza las existencias actuales y todos los pedidos confirmados, aunque se consulte un mes anterior.

**Validación en Casa Miel.** Tras registrar la entrega ficticia el 25 de diciembre, el informe de diciembre muestra $24 de venta, $16,68 de costo, $7,32 de resultado y 30,5 % de margen. El cobro neto del mes es $8. Las compras por $16,20 incluyen insumos aún disponibles y no se vuelven a restar del resultado.

La migración local `1798246855697_business-order-completion.ts` agrega la fecha de entrega o cancelación y los índices de consulta. Conserva las filas antiguas sin asignarles fechas supuestas.

### Catálogo web y solicitudes locales

El catálogo queda desactivado por defecto. En la infraestructura de prueba se aplicó la migración `1798247861617_business-catalog.ts` y se iniciaron Nest y Next con `SOMA_LOCAL_CATALOG=1`, ambos en la interfaz de bucle local. La aplicación de desarrollo usa `EXPO_PUBLIC_API_URL=http://localhost:3010` y el emulador conecta al equipo mediante `adb reverse tcp:3010 tcp:3010`. El enlace local sirve para el navegador del equipo y el emulador configurado. No es una dirección para distribuir a clientes.

La migración local `1798330400000_catalog-editor.ts` añade la identidad pública, los ajustes de cada ficha y las fotos de la web. Las tiendas anteriores conservan la apariencia y los precios originales hasta que se personalicen.

1. En **Mi negocio → Presencia digital → Mi página**, abre el [editor](mi-negocio/editor-web.png). En **Diseño** elige entre las [seis plantillas iniciales](mi-negocio/plantillas.jpg), [Costa](mi-negocio/plantilla-costa.png) y [Tinta](mi-negocio/plantilla-tinta.png). Puedes elegir tarjetas, lista o la distribución de la plantilla por separado para móvil y computadora. Hasta 650 píxeles se usa la portada móvil. Si subes una sola portada, ambas pantallas la comparten. Sin portada se destaca la primera foto disponible o el primer producto.
2. Pulsa **Ver borrador en vivo** en la APK para alternar entre [Móvil](mi-negocio/borrador-movil.png) y [Computadora](mi-negocio/borrador-pc.png). Puedes probar la tienda inactiva y editar debajo de la vista. Las fotos web usan miniaturas. El carrito de prueba no admite envíos. Cerrar la vista conserva los cambios del editor y descarta ese carrito. Si hay un campo inválido se indica que la vista está pendiente de actualizar. Pulsa **Explorar ejemplo** para probar la plantilla con productos ficticios. Activa el catálogo local y abre el enlace. Una vez activo, **Probar con mi catálogo** aplica la plantilla elegida a los datos ya guardados sin publicar los cambios. Ambas vistas de prueba permiten modificar el carrito y omiten el envío de solicitudes. El visitante ve el negocio, la presentación, los nombres, precios y fotos seleccionados. Si falta una foto se muestra la inicial del producto. Pausar bloquea nuevas solicitudes y el acceso a las fotos. Los datos recibidos permanecen disponibles para el negocio.
3. En **Marca**, completa el logotipo, nombre público, frase, presentación, historia, zona, horario y contactos que quieras compartir. Si omites el nombre se muestra el del negocio. Pulsa [Agregar logotipo](mi-negocio/logo-marca.png) y selecciona un PNG transparente o JPEG de hasta 675 kB. Elige **Logo y nombre** para un símbolo o **Solo logo** para una marca horizontal. Puedes dejar el fondo de la plantilla o añadir uno blanco u oscuro. El nombre sigue apareciendo en la portada. Comprueba el [encabezado](mi-negocio/logo-tienda.png) en ambas pantallas antes de guardar. En **Diseño** puedes elegir el color principal o introducir su código hexadecimal, cambiar la tipografía de títulos, escribir un anuncio y situar los datos de contacto tras la portada o al final. El anuncio usa el color exacto y los botones oscurecen los tonos claros para conservar la legibilidad. En **Productos** selecciona hasta 30 productos con receta. Abre una [ficha web](mi-negocio/ficha-web.png) para ajustar el orden, la categoría, la descripción y el precio. Déjalo vacío para usar el precio de la versión seleccionada. Puedes utilizar la foto original, ocultarla o subir una exclusiva para la web. Los cambios se aplican al guardar. Al sustituir una versión revisa la ficha de la nueva antes de guardar.
4. En [Fechas sin entrega](mi-negocio/carrito-fechas.png), selecciona el día, pulsa **Bloquear fecha** y guarda. El bloqueo se aplica a todo el día en Ecuador continental. Afecta únicamente a solicitudes nuevas. Puedes reabrir una fecha. Una fecha abierta está sujeta a revisión de agenda y existencias.
5. El cliente agrega productos al [carrito](mi-negocio/carrito-formulario.png), edita las cantidades y envía una fecha, hora, nombre, teléfono e indicaciones para todo el conjunto. El servidor obtiene los precios, verifica las fechas y registra todas las líneas en una sola transacción. Al reintentar el mismo envío se conserva un solo carrito. Si el catálogo cambió antes del primer envío, hay que revisar la selección.
6. En [Bandeja](mi-negocio/carrito-bandeja.png), desliza para actualizar. Cada carrito agrupa los productos pendientes. **Cotizar y revisar** guarda una cotización por producto con el precio solicitado, la receta y sus insumos originales. Usa un objetivo de margen del 0 % para calcular el precio de equilibrio. [Revisa el costo, el contacto y la franja](mi-negocio/catalogo-revision.png), selecciona o crea un cliente y confirma cada pedido. Ajusta los minutos de anticipación para preparar las tandas en serie y entregar juntas. Si se confirman por separado, cada pedido mantiene su propio cobro y consumo. Para una entrega y un cobro comunes, usa la venta conjunta. Archivar un producto lo retira de la bandeja y conserva la cotización si existe.
7. Al enviar, el cliente recibe un [enlace de seguimiento](mi-negocio/carrito-estado.png). Quien tenga el enlace puede consultar productos, cantidades, importes, fechas y estados. El enlace sigue funcionando al pausar la tienda. Omite teléfono, nombre del cliente, instrucciones, costos, cobros y datos internos. Guarda el enlace para volver a consultar el estado. No se envían notificaciones.

La migración local `1798248370862_business-cart.ts` conserva las solicitudes anteriores como entradas independientes. La prueba de carrito de Casa Miel incluyó un brownie de $2 y dos cajas de $9. El servidor rechazó la fecha cerrada del 31 de diciembre. Con entrega solicitada para el 29 de diciembre a las 14:30, los dos productos suman $20 pendientes de confirmación.

**Prueba anterior de un solo producto.** Se solicitaron 12 brownies con cobertura por $24 para el 28 de diciembre a las 16:30. La APK mostró 102 minutos de producción, costo estimado de $16,80 y resultado previsto de $7,20. La solicitud ficticia quedó cotizada y pendiente de confirmación.

### Enlace, tarjeta y QR de la tienda

En **Mi página → Marca** elige una dirección corta como `casa-miel` y guarda. La sugerencia usa el nombre de la tienda. Se aceptan de 3 a 32 letras minúsculas sin tildes, números y guiones entre palabras. Las rutas `vista` y `borrador` están reservadas. Si otra tienda ya eligió esa dirección, se cancela el guardado completo para que puedas corregirla.

La migración local `1798330700000_catalog-address.ts` conserva el identificador original y las direcciones anteriores. Los QR impresos siguen abriendo la misma tienda después de cambiar de dirección. Pausar el catálogo bloquea todas las rutas y la generación de nuevas imágenes. Las copias que ya se compartieron quedan en los dispositivos de los destinatarios.

Con la tienda activa, abre **Compartir tarjeta, QR o enlace**. La [tarjeta](mi-negocio/compartir-tienda.png) usa el logotipo o la inicial, el color y la frase guardados. Puedes compartir el [QR](mi-negocio/qr-tienda.png) por separado o enviar un mensaje con el enlace desde el menú del teléfono.

Para probar entre dos dispositivos, configura `EXPO_PUBLIC_API_URL` con la IP privada HTTP y el puerto del servidor Next accesible por ambos en la red local. Una dirección con `localhost` solo funciona desde el dispositivo que tiene acceso a ese servidor en su propio puerto local. La vista previa Open Graph necesita un servidor accesible para la plataforma de mensajería. El piloto permanece cerrado con `SOMA_LOCAL_CATALOG` desactivado.

### Tarjeta para redes sociales

En **Marca → Foto de la tarjeta digital** elige una imagen de la biblioteca y guarda. La foto queda disponible para quienes tengan acceso al catálogo y se incluye en la imagen de vista previa del enlace. Quitarla de la tarjeta conserva el archivo en la biblioteca. El cambio es independiente de las portadas móvil y de escritorio.

En **Compartir tarjeta, QR o enlace**, elige el formato según el destino.

| Formato | Tamaño en píxeles | Uso |
| --- | --- | --- |
| [Enlace](mi-negocio/tarjeta-enlace.png) | 1200 × 630 | Vista previa horizontal |
| [Cuadrado](mi-negocio/tarjeta-cuadrada.png) | 1080 × 1080 | Publicación en el perfil |
| [Historia](mi-negocio/tarjeta-historia.png) | 1080 × 1920 | Historias y estados |

Prueba Clásico, Noche o Estudio. **Invertir composición** cambia de lado la foto o el motivo de color. Toca la imagen para revisar el recorte centrado y el QR. Al compartir se utiliza el PNG de la vista previa. La composición, el estilo y el formato se eligen para cada envío. La vista previa automática del enlace conserva el formato horizontal clásico.

### Estudio de publicaciones

Con el catálogo local activo abre **Mi negocio → Presencia digital → Mi página → Estudio de publicaciones**. Si editaste la tienda, guarda primero los cambios que quieras incluir. El estudio usa los datos públicos de la última versión guardada.

- **Productos** toma el precio web y la foto visible de cada ficha. Si la foto está oculta se usa un motivo del color de la tienda. Una rebaja automática incluye la fecha de fin. El QR abre la ficha dentro de la página.
- **Ofertas** incluye las promociones vigentes. Los anuncios de cupón indican que se requiere un código y conservan la clave en privado. El precio de un combo suma una unidad de cada producto con el redondeo del carrito. El enlace lleva a las condiciones del combo o del cupón.
- **Novedades** usa el anuncio superior de Diseño y los banners con texto de Secciones. Un banner conserva su propia foto. El anuncio superior usa la foto de la tarjeta.

Elige una publicación y revisa el diseño, el precio y el mensaje. Comparte el PNG, el QR o el enlace con texto desde el selector del dispositivo. El estudio vuelve a consultar los datos antes de abrir el selector. Si cambió la versión de la tienda, cierra el editor y vuelve a cargar Presencia digital. Las imágenes que ya salieron del teléfono no se actualizan al cambiar los precios.

#### Plantillas de anuncios

Al editar una publicación, toca **Plantilla** bajo la vista previa. Se abre un selector con cinco ejemplos incluidos en la aplicación. Las imágenes de los ejemplos son ilustraciones de demostración. El anuncio utiliza únicamente el contenido público de la tienda.

| Plantilla | Composición |
| --- | --- |
| General | Conserva la tarjeta original del catálogo. |
| Gastronomía | Borde ondulado y precio destacado sobre una franja cálida. |
| Moda | Foto en columna vertical, título en cursiva en el estilo clásico y pie de contraste en formato cuadrado e historia. |
| Artesanías | Imagen enmarcada en arco con detalles florales en los formatos vertical y cuadrado. |
| Servicios | Retrato circular, título en negrita y fondo de dos tonos. |

Elige el formato, el estilo y la posición. Toca la imagen para comprobar el encuadre antes de compartir. Si la ficha no muestra una foto, las cuatro plantillas sectoriales usan un motivo gráfico con el color de marca. La plantilla se aplica a ese envío, sin cambiar las fichas ni la página. La vista previa del enlace utiliza la plantilla seleccionada en formato horizontal clásico. El PNG conserva todas las opciones elegidas.

#### Elegir la foto en Android local

En productos, recetas y fotos de productos o promociones de la biblioteca, selecciona una imagen y pulsa [Usar original](mi-negocio/selector-original.png) para conservar el encuadre sin filtros. Para comparar, pulsa **Mejorar con SOMA**, desliza sobre la foto y elige [Usar mejorada](mi-negocio/selector-mejorada.png) o **Usar original**. Volver cancela la elección. Los comprobantes, logos y portadas conservan sus selectores.

La galería conserva el archivo. Se prepara una copia JPEG de hasta 1600 px en el lado largo y 675 kB. La transparencia se compone en blanco. Las miniaturas privadas tienen hasta 320 px. Las tarjetas públicas secundarias solicitan una versión de hasta 960 px cuando el archivo supera 120 kB y solo se sustituye si pesa menos.

El módulo se activa al compilar con `SOMA_VARIANT=local` en Android 9 o superior. Se probó en Android 15 con datos simulados del propietario, incluido el retorno al formulario y la cancelación. La vista previa de Casa Miel a 375 y 1440 px mantuvo el total al cambiar de tamaño. No se envió ningún pedido.

#### Mejorar la foto de una publicación

El [piloto de recorte local para Android](../mobile/photo-lab/README.md) permite probar fondos y exportar un PNG en una aplicación de ensayo independiente.

En el editor de una tarjeta o publicación con imagen visible, pulsa **Mejorar foto**. La vista previa utiliza la composición elegida. Toca la imagen para ampliarla y usa **Antes** y **Después** para comparar. Si todavía no hay ajustes, **Después** prueba el acabado Natural.

- **Acabado** ofrece Natural, Luminoso, Cálido y Editorial. La corrección automática analiza la luminosidad de la zona visible.
- **Encuadre** permite acercar hasta el 250 % y desplazar el recorte en los ejes con margen disponible. Para mostrar toda la foto en una proporción distinta, elige Fondo suave con el zoom al 100 %.
- **Ajustes** permite modificar luz, intensidad del color, calidez y detalle. Restaurar original deshace esos cambios y el encuadre.

Pulsa **Aplicar al anuncio** para usar el resultado en el PNG. Cerrar el editor descarta los cambios pendientes. Las ediciones duran mientras está abierta la publicación. La biblioteca, la foto del producto y la vista previa automática del enlace conservan la imagen original. No se envía ninguna foto a servicios de edición externos.

### Biblioteca multimedia

La migración local `1798330500000_catalog-media.ts` conserva las imágenes del catálogo y añade nombres, categorías y favoritos. Cada negocio dispone de 128 imágenes, incluidas las anteriores. La galería carga 12 miniaturas por página. Las imágenes sin uso se conservan hasta que el propietario las elimina.

1. Abre **Mi negocio → Presencia digital → Mi página → [Biblioteca](mi-negocio/media-biblioteca.png)**. En **Añadir imagen** elige Productos, Portadas, Logos o Promociones. Ponle un nombre y súbela desde la galería. Si ya tenías un logo guardado fuera de la biblioteca, puedes copiarlo desde aquí.
2. Busca por nombre o filtra por categoría, [favoritas](mi-negocio/media-favoritas.png) o imágenes sin usar. Toca una miniatura para renombrarla, marcarla como favorita o eliminarla con confirmación. Estos cambios y las subidas son independientes del borrador de la tienda.
3. En Marca, Diseño o una ficha de producto, pulsa el botón para cambiar la imagen. Puedes [elegir un recurso existente](mi-negocio/media-elegir.png) o subir uno nuevo. Las categorías ayudan a organizar y permiten reutilizar una imagen en varios lugares. Las promociones se pueden usar como portadas. Guarda el catálogo para aplicar los cambios.
4. Para borrar una imagen en uso, primero quítala de todas las ubicaciones y guarda. La biblioteca es privada. Una tienda activa muestra las imágenes vinculadas. Al pausar, se conservan las asignaciones y la protección de borrado.

### Secciones de la tienda

En **Mi página → [Secciones](mi-negocio/secciones-editor.png)** añade hasta seis bloques entre la portada y el catálogo. El orden se comparte en [móvil](mi-negocio/secciones-movil.png) y [computadora](mi-negocio/secciones-pc.png). Cada bloque admite un título y un mensaje opcionales.

- **Destacados** enlaza hasta seis productos seleccionados con sus fichas y muestra su precio web. Si retiras o sustituyes una versión, revisa los destacados antes de guardar.
- **Banner** combina una imagen con un enlace al catálogo. El texto de una oferta es informativo y no modifica los precios.
- **Carrusel** admite de dos a seis imágenes. El visitante puede deslizar o usar las flechas.
- **Galería** organiza de una a seis imágenes en columnas según el espacio disponible.

Usa **Subir** y **Bajar** para ordenar las secciones o su contenido. La vista previa omite los bloques incompletos y el editor pide completarlos o retirarlos antes de guardar. Retirar una sección conserva los archivos en la biblioteca y los productos en el catálogo. Los cambios solo se muestran en la tienda al guardar.

### Promociones del catálogo

Abre **Mi negocio → Presencia digital → Mi página → [Promociones](mi-negocio/oferta-editor.png)**. Incluye primero los productos en el catálogo. Cada tienda admite una campaña por vez. El borrador propone un 10 % de descuento y un margen mínimo del 20 % para el día actual. Ajusta los porcentajes, los productos y ambas fechas antes de guardar. La vigencia abarca los dos días completos en Ecuador continental y se determina al solicitar el pedido.

- **Automática** muestra el precio web rebajado en las fichas.
- **Cupón** requiere un código de 4 a 20 letras, números o guiones. El negocio lo comparte por su cuenta y los clientes lo aplican en el carrito. Se puede reutilizar durante la campaña.
- **Combo** aplica el porcentaje cuando todos los productos elegidos están presentes con la misma cantidad. Si falta uno o hay cantidades distintas, todos conservan su precio habitual. Los demás artículos siempre mantienen su precio.

Pulsa **Comprobar margen**. SOMA calcula una unidad de cada ficha con las tandas completas, subrecetas, mano de obra, extras y empaque según la receta vinculada. Puede rechazar una promoción rentable solo por volumen. El descuento se redondea por unidad al centavo más cercano. Para guardar, cada precio rebajado debe bajar al menos un centavo, ser positivo y cubrir el margen solicitado. El servidor revisa de nuevo la cantidad real al enviar. Si cambió el total, recarga la página antes de continuar.

La vista previa simula la oferta con independencia de su fecha y permite [probar el cupón](mi-negocio/oferta-carrito.png) sin revelar el código. Para finalizar una oferta, retírala del borrador y guarda. Los pedidos y solicitudes anteriores conservan su precio. Los banners son texto independiente y no se desactivan al vencer la oferta.

### Métricas de la tienda

En **Mi negocio → Presencia digital → [Métricas](mi-negocio/metricas.png)** puedes consultar los últimos 7, 30 o 90 días. El período incluye el día de hoy en Ecuador continental. Pulsa **Actualizar estadísticas** para consultar los datos más recientes.

- **Visitas con solicitud** divide las visitas que enviaron al menos una solicitud entre las visitas registradas en el período. Cada apertura de la tienda genera un identificador aleatorio en memoria. Recargar la página inicia otra visita. Se excluyen borradores, ejemplos y pruebas de plantilla. Abrir el catálogo guardado sí cuenta.
- **Actividad** muestra visitas, visitas que añadieron productos y visitas con solicitud. Quitar un producto del carrito conserva el evento de haberlo añadido. Si el navegador bloquea la medición o falla la conexión, puede faltar actividad. Los pedidos se registran independientemente.
- **Pedidos de la web** agrupa las solicitudes por su fecha de entrada. Un carrito cuenta una vez, aunque contenga varias fichas. Si se confirma una parte, suma las líneas confirmadas con descuentos y excluye las canceladas. El importe puede cambiar al actualizar el estado de un pedido. Consulta los cobros en Caja.
- **[Fichas y promociones](mi-negocio/metricas-productos.png)** muestra las diez fichas con más visitas y cuántas visitas las añadieron al carrito. Una ficha cuenta una vez por apertura al verse al menos el 30 % de su superficie o al añadirla. Los resultados de ofertas se agrupan por tipo. El descuento solicitado incluye todas las solicitudes con promoción y el importe confirmado solo las líneas en oferta con pedido vigente.

La migración local `1798330600000_catalog-stats.ts` añade visitas y guarda el precio web anterior al descuento y el tipo de oferta al solicitar. Los pedidos anteriores siguen disponibles. Las visitas y promociones anteriores a la migración no se reconstruyen. La tabla de visitas guarda el identificador de visita, el negocio, la fecha y los identificadores de productos vistos o añadidos. Si se envía una solicitud, esta incluye el identificador de visita. Los períodos de consulta no eliminan datos antiguos.

### Venta conjunta de un carrito

1. En [Bandeja](mi-negocio/venta-bandeja.png), pulsa **Revisar venta completa**. La APK crea o recupera una cotización por producto pendiente y conserva las cotizaciones originales. Las líneas ya confirmadas o archivadas quedan fuera. No se reserva tiempo hasta confirmar.
2. Revisa el [descuento fijo de la venta](mi-negocio/venta-descuento.png), el resultado previsto y las indicaciones. Si el costo supera la venta, aparece una advertencia. Elige un cliente existente o crea uno con los datos recibidos. Fija la entrega y los minutos de anticipación. Las preparaciones se programan en serie, sin combinar tandas.
3. Registra el anticipo si ya se recibió. Puedes anotar la referencia y adjuntar una foto JPEG o PNG de hasta 675 kB. [Confirma la venta](mi-negocio/venta-confirmacion.png). La creación del cliente, las reservas y el anticipo se guardan en una transacción. Si cambia el carrito o el horario entra en conflicto, se conserva la cotización para volver a intentarlo.
4. En **Pedidos**, abre la [venta completa](mi-negocio/venta-detalle.png). Registra cobros o devoluciones y consulta el [recibo interno](mi-negocio/venta-recibo.png). El saldo del recibo corresponde al momento del movimiento. El seguimiento del cliente muestra los precios finales y el descuento. No incluye datos de contacto, cobros ni comprobantes.
5. En **Taller** se trabaja cada receta por separado. El resumen combina costos reales de tandas cerradas y estimaciones de las pendientes. Al cerrar todas, muestra el resultado real y permite registrar la entrega conjunta, incluso si queda saldo. Para cancelar, primero devuelve cualquier cobro. Los retiros de inventario se conservan.

El descuento se distribuye según el precio de cada línea. Cada cobro se reparte entre los saldos pendientes y cada devolución entre los importes recibidos, asignando los centavos sobrantes a las mayores fracciones. Los informes mensuales cuentan estos importes por producto una sola vez. La migración local `1798248964569_business-sales.ts` agrega las referencias de venta y el registro de movimientos de caja. Los pedidos anteriores siguen con sus importes originales.

**Prueba de Casa Miel.** La venta ficticia del 30 de diciembre tiene un subtotal de $42, descuento de $2,50 y anticipo de $10. Quedan $29,50 por cobrar. Se reservaron 172 minutos, desde las 13:08 hasta las 16:00. Con un costo estimado de $29,20, el resultado previsto es de $10,30. El carrito anterior de $20 se dejó pendiente porque requiere $24,60 en tandas completas.

### Plan comercial y punto de equilibrio

En **Mi negocio → Resultados → Plan**, el [plan de siete días](mi-negocio/plan-comercial.png) usa el día de Ecuador y los seis siguientes. Incluye pendientes anteriores y ordena los pedidos confirmados por inicio. Descuenta el inventario por oferta y arrastra sobrantes entre fechas. El total usa precios cotizados. Cada alternativa compara, para el volumen de envases previsto, la última oferta registrada por proveedor y presentación del mismo nombre y unidad. Se compara una presentación a la vez. No se mezclan ofertas ni se reasignan existencias.

En [Precios a revisar](mi-negocio/margen-volumen.png), elige el margen sobre ventas. El cálculo parte de la última versión del producto y su receta vinculada. Compara el costo guardado con la última oferta del mismo proveedor, nombre, unidad y tamaño, incluidas las subrecetas. Divide el costo de reposición entre las unidades y la fracción de venta disponible tras el margen, redondeando hacia arriba al centavo. El volumen simulado es el de una tanda principal en unidades completas, con un mínimo de una unidad. Las subrecetas se preparan por tandas completas. En caso de pérdida se muestra una cotización mayor si existe entre las últimas 50. Esa referencia conserva sus costos históricos.

En **Resultados → Ventas**, el [simulador mensual](mi-negocio/equilibrio.png) suma gastos fijos adicionales, bajas y costos de cancelaciones. Divide esa suma entre el margen positivo observado en entregas con costo real y resta las ventas medidas para estimar lo que falta vender. Supone que se mantiene el mismo margen y mezcla de productos. Con $24 vendidos, $7,32 de resultado y $100 de gastos, la meta es $327,87 y faltan $303,87. La simulación es temporal y no modifica precios, inventario ni movimientos de caja.

### Caja del negocio

En **Mi negocio → Caja**, el saldo reúne efectivo y transferencias de la cuenta comercial. Se calcula desde el primer movimiento registrado. Si hace falta incorporar un saldo inicial, registra únicamente el importe inicial que aún falte como aporte. Las fechas usan la hora de Ecuador.

- [Hoy](mi-negocio/caja-diaria.png) muestra apertura, entradas y salidas. Los cobros, devoluciones y compras de inventario se incluyen automáticamente. Las compras de inventario se consideran pagadas al registrarlas. No vuelvas a anotar esas compras como gastos. Los aportes y retiros personales cambian la caja sin alterar el resultado.
- [Cuentas](mi-negocio/cuentas-caja.png) muestra las deudas y los saldos de pedidos, descontando anticipos. Para un gasto operativo pendiente, usa Cuenta por pagar e indica concepto, importe y vencimiento. El gasto se reconoce al registrarlo. Cada abono reduce caja y deuda. Los cobros de clientes se registran en Pedidos.
- [Flujo](mi-negocio/flujo-caja.png) proyecta siete días. Supone que los clientes pagan al recibir, que las deudas se pagan al vencer y que los insumos se compran al iniciar la preparación. Lleva los atrasos a hoy. El saldo tras reservas descuenta todas las deudas abiertas y las compras previstas para esos siete días sin contar cobros futuros. Una cifra negativa advierte de una posible falta de liquidez.
- **Mes** permite consultar los movimientos y guardar una vez el resumen de un mes terminado. El resultado toma entregas con costo real y descuenta bajas, costos de cancelaciones y gastos operativos registrados. El cierre conserva la cifra calculada al confirmar. En **Resultados → Ventas**, el simulador incorpora los gastos registrados. Introduce solo gastos adicionales.

**Prueba local.** Casa Miel recibió $18 y compró $16,20 en insumos. Al registrar una factura de luz de $1,50 y abonar $0,50, quedaron $1,30 en caja y $1 por pagar. Si se cobran $63,50, se paga la deuda restante y se compran $15,20 en insumos, el saldo proyectado será $48,60. La prueba dejó el abono y la factura en la base de demostración.

La migración local `1798249952542_business-cash.ts` añade un registro de movimientos manuales por negocio. Cada confirmación se valida bajo bloqueo y los reintentos con la misma secuencia y contenido no duplican importes. Los registros son permanentes. Por ahora no hay correcciones de asientos ni conciliación bancaria.

### Límites actuales

Una cuenta puede crear un negocio. Las cantidades de las recetas son enteras en gramos, mililitros o unidades y la merma se indica en porcentajes enteros entre 0 y 99. Cada oferta registra proveedor y fecha. Una receta admite hasta 80 ingredientes, 20 subrecetas directas y 60 preparaciones dependientes en total. Cada cotización usa un producto y tandas completas en serie. Los minutos disponibles son una comprobación temporal. Se muestran las 50 cotizaciones más recientes. Confirmar un pedido reserva tiempo. Las existencias se verifican al iniciar cada preparación. Los horarios laborales quedan a cargo del usuario. Los cobros solo afectan al registro del negocio. Siguen pendientes los borradores sin conexión, las devoluciones comerciales con ajuste de la venta y la publicación de páginas fuera del entorno de pruebas.

### Variantes de producto en la tienda local

1. En **Productos**, toca **Crear variante** sobre un producto actual con receta. Escribe un nombre distintivo, por ejemplo «Brownies de nuez · 12». Se proponen la receta, las porciones, el empaque, la ilustración y el precio del producto de partida. Revisa esos valores y añade una foto si corresponde. Se crea un producto independiente con su propio historial.
2. En **Mi página → Productos**, incluye las presentaciones que vas a ofrecer. Abre **Editar ficha web** y usa el mismo título en **Ficha compartida**. En las demás opciones puedes tocar la [sugerencia de la ficha](mi-negocio/variantes-apk.png). Para separar una opción borra su título. Un producto sin otras variantes se muestra por su nombre habitual.
3. Cada opción usa su nombre de producto, receta y precio web o, si se deja vacío, el precio de esa versión. El agrupamiento es público y se guarda en el catálogo. Cada combinación disponible, como sabor y tamaño, se registra por separado y cuenta para el límite de 30 productos.
4. En el catálogo se muestra el precio mínimo de las opciones. Al elegir una presentación en [móvil](mi-negocio/variantes-movil.png) o [escritorio](mi-negocio/variantes-pc.png) cambian la foto, la descripción y el precio. El [carrito](mi-negocio/variantes-carrito.png) mantiene cantidades e indicaciones separadas.

La prueba de PostgreSQL solicita una caja de 6 por $9,50 y una de 12 por $17,50. Después cambia ambos precios web a $20 y verifica que la revisión respete los importes solicitados y calcule costos de $3,80 y $5,60 con sus respectivas recetas. No se requieren migraciones nuevas.
