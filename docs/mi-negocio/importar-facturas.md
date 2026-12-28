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

## Abreviaciones y reparto de IVA

En **Mi negocio → Compras → Importar factura**, abre el [PDF de práctica con IVA mixto](ejemplos/compra-iva-demo.pdf). En el paso de ingredientes pulsa **Ver cómo se reparte el IVA**. Las tarifas de este ejemplo son ficticias.

| Línea | Nombre en el inventario de ejemplo | Base con descuento | Tarifa elegida | IVA | Costo del lote |
| --- | --- | ---: | ---: | ---: | ---: |
| HAR. TRIG 1 KG | Harina de trigo | $5,00 | 0 % | $0,00 | $5,00 |
| CHOC AMG 70% 500G | Chocolate amargo 70 % | $2,95 | 15 % | $0,44 | $3,39 |
| ESENC VAIN 60ML | Esencia de vainilla | $1,05 | 15 % | $0,16 | $1,21 |
| Total | | $9,00 | | $0,60 | $9,60 |

Confirma el reparto y revisa cada ingrediente. La primera línea contiene dos bolsas de un kilo. El descuento de la segunda ya está incluido en la base. Para cambiar un importe, añadir una línea o quitarla, pulsa **Deshacer reparto de IVA**. Puedes cerrar la revisión antes de registrar la compra.

SOMA propone coincidencias con los nombres existentes y las equivalencias que hayas decidido recordar para el proveedor. Conserva diferencias de marca, cereal, sabor y concentración. Una sugerencia requiere confirmación. No crea ingredientes al leer el documento.

El reparto está disponible para imágenes y PDF cuando las bases y los impuestos leídos cuadran con el detalle y el total. Si hay varias tarifas, selecciona una para cada línea según la factura. Dentro de cada tarifa se reparte el impuesto proporcionalmente al neto y se asignan los centavos restantes a los mayores residuos, en orden de factura si hay empate. El XML utiliza los impuestos que ya declara por línea.

Si el resumen está incompleto o hay lecturas incompatibles, revisa los importes finales manualmente o importa el XML. La compra guarda el costo final de cada lote. El desglose del reparto se muestra durante la revisión y no se guarda como un registro tributario independiente.

## Supermercados y panadería de Santo Domingo

Ensayo local del 26 de diciembre de 2026. Se procesó una página de cada documento con pdftoppm a 2200 píxeles de lado largo, JPEG calidad 82. Se contabilizó una línea cuando se recuperaron una descripción identificable y su importe. El código, la cantidad y la descripción exacta pueden requerir corrección. Es una muestra pequeña de escaneos públicos, sin capturas de cámara.

| Fuente | Antes | Después | Total leído |
| --- | --- | --- | --- |
| [Tía Indio Colorado, Defensoría Pública, p. 15](https://www.defensoria.gob.ec/images/defensoria/pdfs/lotaip2024/numeral-13/ics_int_19_jun_2024.pdf#page=15) | Bloqueo por claves discrepantes | 1 de 1, código partido pendiente | $0,49 |
| [El Rosado, IESS, p. 33](https://www.iess.gob.ec/documents/10162/9283842/PARTE%2B13#page=33) | 3 de 6 | 4 de 6, dos cantidades pendientes | $5,57 |
| [El Rosado, SEPS, p. 14](https://www.seps.gob.ec/wp-content/uploads/397-VELIZ-CECILIA.pdf#page=14) | Bloqueo por claves discrepantes | 2 de 3, ambas por peso | Pendiente |
| [El Rosado, ECU 911, p. 14](https://www.ecu911.gob.ec/TransparenciaArchivo/NOVIEMBRE2018/EXP%20430%20CUR%201182-ELIZABETH%20NOEMI%20CONSTANTE%20GUALPA.pdf#page=14) | Bloqueo por claves discrepantes | 3 de 3 | $3,86 |

El control de la [clave de acceso del SRI, sección 5](https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar/0865b7a7-b224-4c7f-9356-36d43d77179f/FICHA%20TE%CC%81CNICA%20COMPROBANTES%20ELECTRO%CC%81NICOS%20ESQUEMA%20OFFLINE%20Versio%CC%81n%202.35.pdf#page=11) compara lecturas cercanas en la misma imagen mediante el dígito verificador. Solo propone una clave observada y pide revisarla. No consulta autorizaciones. Dos números distintos o varias claves válidas mantienen el bloqueo. Una cantidad como 0,435 requiere confirmar la unidad antes de convertirla en 435 gramos.

Para practicar con insumos, abre la [compra ficticia de panadería](ejemplos/panaderia-demo.pdf). Se usaron referencias del [catálogo de Megasuperior](https://megasuperior.com.ec/wp-content/uploads/2022/03/Catalogo-megasuperior.pdf). Los códigos, precios, abreviaciones y vendedor del ejercicio son simulados. En PDF y JPEG se recuperaron las cuatro líneas, sus presentaciones y el total de $210,00. El primer insumo son dos sacos de 50 kg. No se encontró una factura pública verificable del proveedor.

## Cómo revisar una foto con sombra o líneas cortadas

El lector local estima el brillo del papel por zonas y compensa diferencias fuertes de iluminación antes de reconocer el texto. Si una fila solo contiene una unidad de medida como «KILOS», se descarta para evitar confundir el peso con el número de paquetes.

Cuando falta dinero para cuadrar la factura, el paso **Ingredientes** puede mostrar **Completar línea** si dos lecturas coinciden en parte del nombre. Comprueba el texto original, corrige el producto y confirma la cantidad y el importe. La sugerencia se mantiene fuera de la suma hasta que confirmes el ingrediente. Si no hay una lectura fiable del precio, se deja vacío. Si falta el total de la factura, primero debes copiarlo del comprobante en el paso de datos de compra.

En una segunda prueba con los dos JPEG de El Rosado que tenían omisiones se observaron estos resultados.

- En la página 33 del IESS se mantuvieron cuatro líneas y aparecieron dos sugerencias para completar, con importes de $2,29 y $0,98. Las seis suman $4,89 antes del impuesto.
- En la página 14 de la SEPS se mantuvieron dos líneas de fruta por peso y apareció la sugerencia de manzana Gala, sin importe. El total de la factura también requiere revisión manual.

Se probaron tres variantes JPEG de la compra ficticia de panadería con sombra lateral simulada, contraste reducido y ambos efectos combinados. Antes de corregir la iluminación, las dos variantes con sombra confundían el peso de un bloque con 15 paquetes. Tras el cambio, las tres conservaron las cuatro líneas, cantidades, presentaciones y el total de $210,00. Falta validar con fotos de cámara y papel térmico real.
