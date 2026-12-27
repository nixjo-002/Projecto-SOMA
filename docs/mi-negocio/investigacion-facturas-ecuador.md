# Importar compras desde facturas ecuatorianas

Investigación local del 26 de diciembre de 2026. El diseño inicial se conserva como referencia. Consulta el [alcance del importador local](importar-facturas.md).

## Fuentes y prueba práctica

El [SRI publica la ficha técnica 2.35 y los esquemas de factura](https://www.sri.gob.ec/facturacion-electronica). Su [manual de consultas](https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar/5488e5a9-f011-4159-91c9-c3d6fd670cc2/Manual%20Comprobantes%20Electr%C3%B3nicos%20-%20Internet.pdf#page=18) describe la descarga del XML y de la representación impresa. También distingue [facturas, notas de venta y tiquetes](https://www.sri.gob.ec/facturacion-fisica).

[Supermaxi Santo Domingo](https://www.supermaxi.com/locales/supermaxi-santo-domingo) e [Importadora Caranqui](https://importadoracaranqui.com/categoria-producto/productos-empacados/harina/) son candidatos locales para probar el flujo. Se verificaron ubicación y catálogo público. No se obtuvo una factura de harina de esas sucursales. En el catálogo de Supermaxi figuran dos harinas La Original de 1000 g, [con polvo de hornear](https://www.supermaxi.com/producto/harina-de-trigo-con-polvo-de-hornear-la-original-1000-g-1822502) y [sin él](https://www.supermaxi.com/producto/harina-de-trigo-sin-polvo-de-hornear-la-original-1000-g-1822700). La marca y el tamaño no bastan para identificarlas.

| PDF público analizado | Observación |
| --- | --- |
| [Estación de servicio de Santo Domingo, pág. 15](https://www.funcionjudicial.gob.ec/lotaip/documentosdirecciones/financiero/2023/ABRIL/9999-1713487302-18-03-2023.pdf#page=15) | Cantidades y precios fraccionarios. Separar gastos de ingredientes. |
| [Minimercado de Pastaza, pág. 35](https://www.pastaza.gob.ec/leytransparencia/2024/agosto/anexos/ce_1432.pdf#page=35) | Venta por libras, paquetes, descuentos porcentuales y precios con tres decimales. |
| [Corporación Favorita, pág. 7](https://www.aviacioncivil.gob.ec/wp-content/uploads/downloads/2023/05/TOSCANO-BORJA-MARCELO-ANDRES-F-74.pdf#page=7) | Descripciones abreviadas. Un renglón de tortillas incluye la palabra harina. |

En los tres PDF, pdftotext dejó cero caracteres al excluir espacios. Se renderizaron las páginas indicadas en gris con pdftoppm a 2400 píxeles de lado mayor. Tesseract 5.5.5 con segmentación 6 y modelo inglés leyó 7 kg en vez de 2 kg en una línea de azúcar. Con el modelo español rápido recuperó 2 kg pero alteró el código y confundió separadores. La segmentación 11 recuperó varias descripciones aisladas. Esta prueba de escritorio identifica riesgos. No mide precisión general ni rendimiento Android. Se excluyeron del repositorio documentos y datos de compradores.

## Experiencia propuesta

1. **Compras → Importar factura.** Abrir XML o PDF, fotografiar o elegir imágenes. Admitir varias páginas con revisión de recortes, reflejos y solapamientos. Mantener registro manual y permitir guardar borrador.
2. **Revisar compra.** Mostrar proveedor, fecha, total y un botón como «Revisar 2 dudas». Permitir corregir todos los campos interpretados, incluidos RUC, número, emisión, compra, recepción, detalle, marca, cantidades, presentación, descuentos, impuestos y totales. Mantener la lectura original junto a cada corrección. Distinguir autorización, vencimiento de pago y caducidad del producto.
3. **Resolver dudas.** Mostrar cada línea junto a su recorte, explicar la sugerencia y ofrecer buscar, cambiar presentación, crear explícitamente, excluir o clasificar como empaque, gasto o compra personal. Conservar los importes excluidos para cuadrar el recibo. Permitir recordar y deshacer equivalencias por proveedor.
4. **Recepción y pago.** Indicar qué llegó y si pertenece a una orden previa. Confirmar importe pagado, fecha de pago, saldo y vencimiento. Los medios de pago impresos son sugerencias. No deducir que una compra ya está pagada.
5. **Confirmar.** Mostrar existencias antes y después, salidas de caja y deuda. Bloquear discrepancias monetarias, cantidades sin unidad fiable y duplicados confirmados. Volver al borrador sin crear artículos ni movimientos.

## Reglas de identificación

Separar proveedor, ingrediente, presentación y lote. La receta usa el ingrediente. La presentación indica marca, contenido y unidad. La oferta vincula proveedor y precio. El lote conserva origen, costo real y caducidad.

- Priorizar una asociación confirmada en el mismo negocio por RUC y código de producto. Preservar ceros iniciales. Revisar códigos genéricos, reutilizados o en conflicto con unidad, contenido o variante. Nunca identificar por código de otra tienda.
- Normalizar mayúsculas, tildes, separadores y unidades en una copia. Proteger las diferencias entre con y sin, cereal, integral, leudante, concentración y sabor. La similitud textual solo ordena candidatos.
- Guardar alias confirmados por negocio y proveedor, versionados y reversibles. Evitar altas automáticas y fusiones históricas. No aprender de lecturas sin revisar.
- Distinguir unidades facturadas y contenido. Dos paquetes de 1 kg suman 2000 g. Si el precio es por kg a granel, convertir una sola vez. Conservar precisión decimal hasta conciliar importes.

### Casos de aceptación

Ejemplos de prueba, no transcripciones atribuidas a comercios locales.

| Lectura | Decisión esperada |
| --- | --- |
| HAR TRIG S/P 1KG y HAR. TRIGO S/P 1000 G | Proponer la misma presentación solo si S/P fue confirmado y coinciden marca, contenido y variante. |
| HAR TRIG C/P frente a HAR TRIG S/P | Bloquear unión por diferencia de variante. |
| Harina de trigo sin polvo de 900 g y 1 kg | Posible ingrediente común, presentaciones distintas. |
| HARINA X LIBRAS | Pedir tipo y peso real antes de convertir. |
| Tortillas de harina | No sugerir harina como materia prima. |
| HAR 001 con dos candidatos | Pedir elección, sin crear automáticamente. |
| Dos emisores usan 001 | Mantener asociaciones separadas. |
| El código de 1 kg ahora dice 900 g | Revisar sin modificar compras antiguas. |
| Misma clave en XML y foto | Abrir el registro existente sin repetir lotes, caja ni deuda. |
| Dos tiquetes de igual total y fecha | Advertir de posible duplicado, sin fusionar por importe. |
| Dos líneas idénticas | Conservar ambas hasta revisar cantidades y total. |
| Orden recibida y factura posterior | Conciliar con la recepción existente. |

## Implementación posterior

- La APK declara expo-document-picker y expo-image-picker. Priorizar XML de factura suelto o dentro de una autorización. Leer emisor, clave de acceso de 49 dígitos, establecimiento, punto de emisión, secuencial, líneas, código principal y auxiliar si existe, descuentos, impuestos y pagos. Separar notas de crédito y documentos de prueba. Leer un archivo no verifica su autorización ni vigencia.
- En el teléfono se detectó Android API 35. Evaluar [PdfRenderer.Page.getTextContents](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getTextContents()) con posiciones y [ML Kit latino integrado](https://developers.google.com/ml-kit/vision/text-recognition/v2/android) para fotos o páginas escaneadas. Resolver columnas y descripciones partidas. Medir tiempo, memoria, tamaño de APK y errores por campo. Mantener separado el OCR bancario de backend/src/charges/ocr.service.ts.
- mobile/src/business/offerHistory.ts agrupa por nombre y unidad. inventory.ts consume por identificador de oferta. Introducir identificadores estables y equivalencias aprobadas sin alterar recetas guardadas. Agrupar nombres en pantalla no vuelve intercambiables los lotes.
- backend/src/businesses/inventory.service.ts registra una oferta por compra. cash.ts fecha la salida por creación del evento. Separar emisión, recepción, pago e instante de registro. Respetar cierres de caja y evitar cargar hoy una compra pagada otro día.
- Usar una cabecera con líneas vinculadas a recepciones, lotes y pagos. Conciliar impuestos y descuentos por renglón y totales con aritmética decimal. Distribuir redondeos explícitamente. No imponer una tasa única ni sumar todos los impuestos automáticamente al costo del ingrediente.
- Confirmar en una transacción con versión de inventario, identificador de reintento y unicidad por negocio para claves de acceso válidas. Sin clave, contrastar emisor, tipo, establecimiento, punto y secuencial normalizados. Evitar repetir un pago o una deuda por cada lote.
- Limitar páginas, resolución y tamaño de archivos. Desactivar entidades XML externas, limpiar temporales y excluir información personal de los registros de diagnóstico. No pedir credenciales del SRI ni remitir documentos a servicios externos.
- Validar primero el borrador XML y la asignación con datos sintéticos. Incorporar PDF y fotos al mismo borrador. Probar compras mixtas, recepciones parciales, fallos intermedios y reintentos simultáneos antes de activar escrituras. Medir errores de cantidad, asociaciones incorrectas y tiempo de revisión con muestras locales autorizadas.
