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

## Prueba con comprobantes de Santo Domingo

El servidor usa Tesseract y una segunda lectura de celdas por posición. Para la segunda pasada sobre JPG o PNG necesita ImageMagick 7 en /usr/bin/magick. Si falta, conserva la lectura básica. En PDF escaneados reutiliza la imagen gris de Poppler. Evita enderezar tablas que ya tienen líneas horizontales largas para preservar los decimales.

Prueba local del 26 de diciembre de 2026 con páginas públicas renderizadas en gris a 2200 píxeles de lado largo y comprimidas en JPEG con calidad 82. Queda pendiente probar la cámara física con sombras y perspectiva.

| Comprobante público | Resultado en la muestra |
| --- | --- |
| [Mini Market Antojitos, MSP, pp. 24 y 25](https://intranet.msp.gob.ec/images/Documentos/Ley_de_Transparencia/2025/ENERO%202025/zona%204/15.pdf#page=24) | La primera imagen pasó de cero filas a cuatro, con importes de $2,39, $1,09, $0,65 y $0,87. Con el PDF de dos imágenes se leyó el total de $5,75. Con solo la primera página quedó pendiente. |
| [Los Agachaditos de la Y, CONAFIPS, p. 10](https://www.finanzaspopulares.gob.ec/wp-content/uploads/2025/04/0056.pdf#page=10) | Dos filas. El pago coincidió con el subtotal más IVA y permitió recuperar $5,25 pese a la pérdida del separador decimal. |
| [Hotel Bruxelles, Educación, p. 20](https://educacion.gob.ec/wp-content/uploads/downloads/2024/06/CUR-1165-1169.pdf#page=20) | Se recuperaron $35,00 por coincidencia del pago con el subtotal más IVA. La línea de alojamiento quedó incompleta. |
| [Estación Parada Santo Domingo, Judicatura, p. 15](https://www.funcionjudicial.gob.ec/lotaip/documentosdirecciones/financiero/2023/ABRIL/9999-1713487302-18-03-2023.pdf#page=15) | Se leyó $5,00 y se ignoró el valor sin subsidio. El proveedor quedó pendiente. La cantidad fraccionaria no se convierte en paquetes. |

Al rotar dos grados y recomprimir la primera página del minimercado con calidad 76, se conservaron cuatro importes y una cantidad quedó pendiente. Estos resultados corresponden a esas imágenes concretas. Los servicios y el combustible se usaron para probar cabeceras e importes. No se registraron compras. Las pruebas automatizadas utilizan datos ficticios.
