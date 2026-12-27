# Repostería · Del primer ingrediente al cierre del encargo

Revisión local de `18229f42`, 27 de diciembre de 2026. El negocio de prueba fue Dulce Taller, con seis recetas, ocho productos y cero lotes iniciales. Se usaron copias desechables de PostgreSQL y los servicios de SOMA. Las observaciones de pantallas corresponden a lectura de código. Quedan pendientes el recorrido táctil, la cámara, el teclado, la legibilidad y los tiempos en un teléfono. La entrada de factura se probó con datos estructurados de prueba, sin evaluar reconocimiento óptico.

## Seguimiento · Precios y pagos de adicionales

Prueba local repetida tras los ajustes de las secciones 2 y 3. Al registrar tres bolsas de harina por $9,90, tanto con la oferta original como con una actualizada, la previsión para la torta de doce porciones fue de $13,59 con empaque. Al incluir las rosas de $3, ambas rutas dieron $16,59. El consumo real sumó $16,60 por el redondeo de lotes. Se entregó y cobró la venta de $33 y quedó el saldo del cliente en cero. La deuda al proveedor siguió en $9,90.

En preparaciones, el costo de reposición toma el precio por paquete de la compra más reciente del mismo ingrediente, proveedor, unidad y presentación. Se compara la fecha de compra en Ecuador continental con la referencia manual y se desempata por registro. Una factura anterior no desplaza un precio posterior. Las versiones de receta, las cotizaciones guardadas y el costo de los lotes se conservan. La revisión web utiliza esa misma referencia para calcular el costo interno cuando se crea la cotización de la solicitud. Los precios al público no se actualizan automáticamente.

**Recorrido para pagar un adicional.** Después de terminar la preparación, abrir Caja → Gasto pagado, elegir el pedido y confirmar el importe real completo. El movimiento queda enlazado a ese pedido. En la prueba se descontaron $3 de caja y el resultado mensual permaneció en $16,40. Se comprobó que repetir el envío no duplicara el pago y que otro gasto independiente sí redujera la utilidad del cierre. Usar «Otro gasto del negocio» para desembolsos independientes. Registrar el mismo adorno como gasto general aún puede duplicar el costo. Los registros antiguos no se clasifican automáticamente. El vínculo cubre un pago completo por adicional, sin abonos parciales.

Aplicar la migración `1798332800000_business-extra-payment` antes de actualizar la API. La prueba se hizo en PostgreSQL local. Quedan por validar la selección táctil del pedido en el teléfono y el recorrido público desde el navegador.

## Seguimiento · Existencias tras actualizar precios

Se repitieron los dos recorridos de la sección 1 tras corregir el inventario. En ambos se pudo elaborar la torta sin recomprar harina, entregar y liquidar los $33. El costo real fue $16,60, la ganancia $16,40 y la deuda de la factura $9,90. Los valores de la tabla original documentan el fallo previo. El seguimiento de precios y pagos recoge la revisión posterior de las secciones 2 y 3.

En negocios con actividad `preparations`, el servidor agrupa las ofertas del mismo negocio que coinciden en nombre, proveedor, unidad y tamaño, sin distinguir mayúsculas. Se utiliza el destino del lote cuando ya hubo sustitución expresa. Los consumos utilizan primero los lotes vigentes que vencen antes y conservan el importe de cada lote. La agrupación no reescribe compras, consumos ni recetas. Las reservas mínimas previas se consolidan usando el mayor umbral hasta que el usuario lo edite.

Para comprobarlo en Android, actualizar primero la API local y volver a abrir el negocio. Registrar otro precio de la misma presentación y comprar a crédito con la nueva oferta. Verificar una sola existencia en Inventario, los costos separados de los lotes, la disponibilidad al preparar con la receta anterior y la ausencia de una compra duplicada. Probar un segundo pedido que exceda el saldo y comprobar que solo se sugiere cubrir el faltante. No hace falta migrar la base.

## Decisión de la auditoría inicial

Resolver primero la continuidad entre precios, compras e inventario. Una repostera puede tener harina y verse obligada a registrar otra compra para preparar una torta. Conservar el catálogo, las versiones de recetas, las cotizaciones aceptadas y el costo histórico de los lotes.

## Recorrido de una repostera

| Paso | Lo que hay | Punto de control |
| --- | --- | --- |
| 1. Abrir el negocio | El perfil de preparaciones guía por ingrediente, receta, producto, cotización y pedido. Permite empezar con un precio, existencias o una compra. | Un precio sirve para calcular. Para producir se necesita un lote. Las altas antiguas sin actividad no reciben automáticamente esta experiencia. |
| 2. Definir costos | Se guardan hora, luz, agua y gas para recetas nuevas. Hay revisión por tanda, tiempos y sobrantes. | Al modificar tarifas, las recetas ya guardadas conservan los valores anteriores. Conviene que la revisión de rentabilidad identifique también este caso. |
| 3. Vender lo habitual | Se puede elegir una presentación existente, agregar un concepto por unidad, cliente o nombre provisional, día, indicaciones y una foto privada. | La fecha tentativa no reserva horario. Un nombre escrito requiere elegir o registrar al cliente al confirmar. Dos decoraciones distintas requieren encargos separados. |
| 4. Confirmar y cobrar | La agenda controla disponibilidad y el anticipo reduce el saldo. En la prueba de $33, al recibir $10 quedaron $23. | La cancelación con dinero recibido se bloqueó hasta devolverlo. Repetir la devolución con la misma secuencia conservó solo dos movimientos, +$10 y −$10. |
| 5. Abastecer | Una factura a crédito por tres bolsas de $3,30 generó $9,90 pendientes al proveedor. | El insumo al que se asigna el lote decide si se puede preparar. Véanse los dos recorridos siguientes. |
| 6. Preparar y entregar | Se confirman consumos, rendimiento, tiempo, costo real del adicional y empaque. En el recorrido A se entregó, se cobraron los $23 restantes y el saldo llegó a cero. | La venta no creó más recetas ni productos. La demo estándar necesita existencias para probar la producción completa. |
| 7. Revisar resultados | Al entregar se registraron $33 en ventas y $16,60 de costo. La cuenta por pagar de inventario quedó separada. | Hay riesgo de volver a descontar el adorno si se registra como gasto pagado en Caja. |
| 8. Comparar canales | El simulador calcula con la versión de receta. Ventas puede usar reposición. La conversión de solicitudes web calcula con la receta guardada según el código. | La prueba del simulador y Ventas mostró una diferencia de $0,41 en la misma torta. Queda probar la solicitud web desde un navegador. |

## Casos reproducidos y criterios de corrección

### 1. La compra puede quedar fuera del inventario disponible para la receta

Partir en cada caso de la torta de vainilla con chocolate de doce porciones a $28. El bizcocho lleva harina de Molino Demo, registrada a $1,65. Comprar tres bolsas idénticas a $3,30 cada una mediante factura a crédito. Abastecer los demás insumos. Cotizar una torta con rosas de $3 y cobrar $5 adicionales. Conservar cantidades y tiempos previstos, sin guardar sobrantes.

| Operación | A · Factura vinculada a la oferta original | B · Actualizar primero el precio y vincular a la nueva oferta |
| --- | --- | --- |
| Deuda al proveedor | $9,90 | $9,90 |
| Costo previsto | $16,18 | $16,59 |
| Inicio de producción | Permitido | Bloqueado por falta de harina |
| Costo real | $16,60 | No se pudo terminar |
| Ganancia de la venta | $16,40 | No corresponde calcularla como entregada |

El precio de reposición compara nombre, unidad, proveedor y tamaño. La producción consume por identificador de oferta. Una nueva oferta crea otro identificador. La sustitución al comprar permite dirigir un lote al insumo requerido. Esa opción no reasigna la compra ya registrada. El formulario de factura prioriza ofertas actuales y equivalencias recordadas.

**Criterio de aceptación.** En ambos recorridos, reconocer los lotes compatibles del mismo negocio, respetando vencimiento, consumo previo y costo de cada lote. Mostrar la coincidencia o pedir confirmación cuando haya variantes ambiguas. Evitar que dos recetas reserven la misma existencia dos veces. Rechazar cruces entre negocios, unidades incompatibles y sustituciones dudosas. Probar también una compra parcial y una factura con abreviatura.

### 2. El precio de factura y el de reposición pueden divergir

En A se utilizó el costo real del lote al preparar. La factura reutilizó una oferta cuyo precio seguía siendo $1,65. La previsión quedó $0,42 por debajo del costo final. En B, sin adorno, a igual cantidad y precio de venta de $27,96, los servicios devolvieron $13,59 en Ventas y $13,18 en la simulación. Los $0,41 corresponden a la comparación entre estimaciones. El cálculo de lotes y el de receta tienen redondeos distintos.

**Criterio de aceptación.** Mostrar la procedencia y vigencia del precio, incluyendo compras recientes y preparaciones internas. Distinguir el costo histórico del previsto al reponer. Al comparar sobre la misma base deben coincidir Ventas, simulador y revisión web. No modificar acuerdos anteriores ni el precio publicado al cliente.

### 3. El adorno pagado puede contarse dos veces

En A la ganancia ya incluía el adorno de $3. Al registrar el mismo pago como gasto ordinario, Caja bajó $3 y la fórmula mensual arrojó $13,40 en lugar de $16,40. Se reprodujo registrando el movimiento y aplicando la fórmula de Resultados. El doble descuento requiere esa segunda acción del usuario. Registrar el costo al preparar por sí solo tampoco registra la salida de dinero.

**Criterio de aceptación.** Vincular el pago al costo ya incluido en el pedido. Una sola salida de $3, ganancia de $16,40, reintento sin duplicar y gasto independiente todavía deducible. Comprobar pago posterior, cancelación y cierre mensual.

## Evidencia y próxima prueba

Pasaron 290 pruebas móviles de negocio, 43 unitarias del servidor y 39 de integración con PostgreSQL. Los casos manuales anteriores amplían esa cobertura. Revisar en el teléfono una copia con lotes suficientes, una factura con precio cambiado y un encargo con anticipo. Verificar que la persona puede distinguir cuánto cobrar, cuánto comprar y cuánto queda por cobrar sin recalcular fuera de SOMA.

Referencias principales en `mobile/src/business` — `navigation.ts`, `RecipeEditor.tsx`, `Editor.tsx`, `InvoiceSheet.tsx`, `inventory.ts`, `RunSheet.tsx`, `quotePlan.ts`, `planning.ts` y `cash.ts`. En `backend/src/businesses` — `invoice.ts`, `price-review.ts`, `businesses.service.ts`, `production.ts`, `orders.service.ts`, `catalog.service.ts`, `insights.ts` y `cash.ts`.
