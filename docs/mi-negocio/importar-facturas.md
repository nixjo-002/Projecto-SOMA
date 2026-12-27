# Importar una compra en SOMA local

En **Mi negocio → Compras → Importar factura**, abre el [XML de ejemplo](ejemplos/compra-demo.xml) o el [PDF equivalente](ejemplos/compra-demo.pdf). Son datos ficticios para una cuenta de prueba. Si solo quieres revisar, sal antes de confirmar. Si confirmas, se registrará una compra real en la cuenta abierta.

1. Comprueba el vendedor, el RUC, el número, las fechas y el total de $6,25. La fecha de compra determina la salida de caja inicial. Cambiar el proveedor o RUC obliga a revisar otra vez las asociaciones.
2. Asigna HAR TRIGO 1 KG a la harina de trigo de tus recetas. Revisa que sean dos paquetes de 1000 g y $5 en total. Después revisa la bolsa de azúcar de 500 g por $1,25. En XML se usa el neto después del descuento y se agregan los impuestos de la línea. En PDF o foto verifica el importe final frente al original, especialmente si el impuesto se muestra separado.
3. Prueba un abono de $2,50 y una fecha de vencimiento. En la confirmación deberían aparecer dos lotes, una salida de $2,50 y una sola deuda de $3,75. El otro archivo representa la misma factura y no puede registrarse otra vez.

**Recordar** vincula el código, descripción, unidad y contenido con el ingrediente elegido para ese RUC y negocio al guardar. En otra factura puedes elegir otra asociación y volver a marcar Recordar para corregirla. Las sugerencias requieren confirmación. Los lotes conservan el costo real sin cambiar el precio de las recetas anteriores.

## Límites de esta versión

- El XML se procesa en el teléfono, hasta 1,5 MB. Se admite factura de ambiente de producción o autorización con comprobante. Se comprueba coherencia de la clave si existe. No se certifica firma, validez fiscal ni autorización en línea.
- Los PDF de hasta cuatro páginas y las imágenes JPG o PNG de hasta 6 MB se envían al servidor local. El lector procesa en memoria y devuelve texto. Puede omitir líneas o confundir columnas. La app permite agregar, quitar y corregir líneas antes de guardar.
- Se admiten entre 1 y 80 líneas de inventario, con cantidades enteras de paquetes y contenido entero en g, ml o unidades. Se exige que todos los importes sean positivos y sumen el total. Para facturas mixtas con gastos, compras por peso sin conversión fiable u órdenes ya pendientes, usa el flujo manual correspondiente. No aumentes el costo de ingredientes para cuadrar una diferencia.
- Se necesita la migración 1798331700000 y un servidor Linux con bubblewrap, prlimit, Poppler (pdfinfo, pdftotext, pdftoppm) y Tesseract con spa.traineddata en ~/.local/share/soma-ocr/ del usuario del servicio. El lector admite una operación simultánea por proceso con un máximo de 12 segundos. El modelo OCR se instala fuera del repositorio.
