# Administración de grupos en Android · Comprobantes de WhatsApp

Revisión del 27 de diciembre de 2026 sobre la base `f2d0a5e8`. La intervención cubre la bandeja del administrador general, el formulario nativo que también abre Caja y las opciones avanzadas de cobro de un comprobante. La revisión de código y las simulaciones se hicieron sin teléfono, sin servicios de negocio y sin enviar pagos ni mensajes.

## Recorrido revisado

| Paso | Fricción encontrada | Comportamiento implementado |
| --- | --- | --- |
| Buscar | Dos envíos del mismo importe y socio eran difíciles de distinguir. | Búsqueda por términos combinados, incluidos nombre, grupo, banco, importe y referencia. La referencia aparece en la fila. La búsqueda conserva los identificadores originales. |
| Abrir | Una imagen fallida podía llevar a tocar el botón de reprocesar. | Recargar solo la imagen es independiente de reprocesar. Cada detalle se monta con su propio identificador para aislar mensajes, errores de imagen y diálogos. |
| Reprocesar | La lectura puede terminar registrando el pago. | Se advierte del posible registro automático antes de pedir el reprocesamiento. Se bloquean toques repetidos durante la solicitud y se consulta el estado actualizado. |
| Descartar | Elegir el motivo enviaba la decisión inmediatamente. | La segunda decisión muestra motivo y contexto. El aviso depende de si SOMA había prometido una respuesta. Retirar sin aviso conserva su propia confirmación. |
| Asignar | Al abrir el pago se perdía el mensaje y al desplazarse se perdía la diferencia por asignar. | Grupo, mensaje, foto ampliable y resumen fijo. La imagen debe cargar antes de revisar. Una foto fallida puede recargarse sin iniciar un nuevo procesamiento. |
| Corregir | Al escribir otro importe se borraba la distribución manual. | Se conservan las líneas editadas. La sugerencia se recalcula automáticamente mientras no haya ediciones manuales. Restablecerla pide confirmación. |
| Familia y anticipos | Se escribía cargo por cargo y los vencimientos futuros se abrían para todos. | Añadir aplica al cargo elegido el menor entre saldo disponible y capacidad restante, en centavos. Quitar libera el importe. Cada persona despliega sus futuros por separado. Se conserva la prioridad del remitente y el desglose de multas. |
| Volver | Cerrar la revisión desmontaba todo el reparto. | Atrás desde la confirmación vuelve a editar. Abandonar cambios o pasar a las opciones avanzadas advierte del descarte. Cancelar desde la bandeja recupera la ficha elegida. |
| Registrar | No se identificaba el pago al regresar a la bandeja. | Resumen tras el éxito y acceso al siguiente pendiente dentro del filtro cuando la actualización haya sido verificada. La consulta de un intento anterior se distingue del cobro actual. |
| Opciones avanzadas | El pie web permitía solicitar $10 con $40 recibidos y sin revisar. En pantallas estrechas el encabezado familiar desplazaba los cargos fuera del área útil. | Encabezado y cargos comparten desplazamiento móvil. El pie indica la diferencia, bloquea ediciones abiertas, exige cuadre y confirmación, y vuelve a comparar el total de los cargos recalculados antes de enviar. |

## Alcance financiero y límites

- La bandeja solicita hasta 100 registros recientes y presenta hasta 25 resueltos. El buscador filtra los datos recibidos. No equivale a un buscador histórico. Un comprobante fuera de la ventana después de reprocesar no se da por pagado por su ausencia.
- La aplicación conserva el bloqueo para duplicados, remitentes ambiguos y envíos sin grupo claro. Se conserva el monto detectado cuando existe. Una discrepancia requiere revisar el comprobante. No se carga dinero a un familiar por coincidencia telefónica.
- El borrador vive durante la edición en memoria. No se transporta a la vista web ni se conserva al cerrar el proceso de la aplicación. El identificador persistente de un intento nativo sigue destinado a comprobar su resultado sin reenviar el dinero.
- El control del importe añadido al formulario avanzado es de interfaz. El endpoint web de pago por lote sigue sin aportar la misma identificación de intento y revalidación del remitente que el flujo nativo. Queda pendiente la paridad del servidor, incluida una prueba concurrente contra PostgreSQL. No se modificaron el backend, las reglas de asignación automática, las migraciones ni los registros existentes.

## Evidencia y pruebas pendientes

Las pruebas de `receipts.test.ts` y `paymentPlan.test.ts` cubren búsqueda, orden de pendientes, multas, centavos, cambios de importe y reparto familiar. `PaymentPanelFooter.test.tsx` intercepta la red y verifica faltantes, excesos, edición activa, cancelación, recálculo y confirmación de la referencia exacta.

En una simulación local adicional se montaron NativeReceipts, ManualPayment y SomaDialog con controles y red simulados. Con dos transferencias iguales de $42 se eligió la segunda, se cancelaron reprocesamiento y descarte, se repartieron $21 por persona, se volvió a editar y se descartó el borrador. Al repetir y confirmar se observó una sola petición simulada con la segunda referencia y dos líneas de 2100 centavos. El botón de siguiente pendiente abrió la primera referencia.

Antes de distribuir Android, comprobar en un entorno aislado con datos de prueba lo siguiente.

1. Abrir el teclado con letra grande y una familia larga. Verificar que se pueda editar el último cargo, leer el saldo y cerrar la foto sin perder los valores.
2. Cancelar y reabrir un comprobante con foto ilegible, probar un envío sin importe y comprobar un anticipo elegido explícitamente. Revisar el comportamiento de Atrás de Android, la X y el fondo.
3. Interrumpir la respuesta al registrar. Recuperar el intento desde Caja y verificar un solo asiento, su comprobante y el aviso simulado. Repetir con cambio de saldo, vínculo o permisos antes de guardar.
4. Comprobar los dos caminos de descarte y los resultados de reprocesar cuando sigue pendiente, se aplica o falla. Verificar que recargar la foto no invoque el procesamiento.
5. Probar el acceso delegado y la bandeja general por separado, con copias sin conexión y al recuperar la red. Revisar el regreso desde las opciones avanzadas y la continuidad del filtro en el recorrido nativo.

## Segunda revisión local · Bandeja y abono por persona

La bandeja separa «Asignar» y «Revisar». Para aparecer en «Asignar» se requieren permiso de registro, socio, grupo, imagen e importe positivo, sin reintento de lectura pendiente. Es un filtro visual. El servidor sigue decidiendo qué acciones admite cada registro. La búsqueda incluye el mensaje y la causa. «Siguiente pendiente» respeta la selección visible.

«Abonar hasta hoy» distribuye el importe indicado solo entre los cargos de la persona elegida, desde el vencimiento más antiguo. Respeta los abonos anteriores y deja cualquier exceso disponible. Para repartir a familiares se deben cubrir primero los cargos exigibles del remitente. Los anticipos requieren selección explícita. «Deshacer último abono» restaura el reparto anterior mientras no haya una nueva edición. Estas acciones modifican el borrador local y el registro sigue requiriendo confirmación.

Se probaron 166 casos móviles, tipos, lint y exportación local de Android y web. Una simulación adicional con datos ficticios verificó el paso por filtros sin resultados, búsqueda por referencia, abono por persona, deshacer, cancelar y volver a asignar. Queda pendiente verificar en Android el uso con teclado, desplazamiento y tamaño de letra grande. No se usó el dispositivo ni se generó un instalador en esta revisión.
