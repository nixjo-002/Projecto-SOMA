# Preparación de la ficha de Google Play

Borrador para el titular. Confirmar el texto y las respuestas en Play Console con la configuración efectiva de producción antes del envío.

## Funciones financieras

SOMA registra ingresos, gastos, metas y ahorros personales. Los grupos son cerrados. Sus integrantes aportan los fondos y la administración del grupo decide las solicitudes de préstamo. El socio puede simular, enviar y seguir una solicitud. La administración puede ajustar el monto o el plazo. SOMA registra aportes, comprobantes, cuotas, multas, intereses y pagos. El operador de SOMA no aporta el dinero, no determina la aprobación, no conecta al usuario con prestamistas externos ni cobra por tramitar la solicitud.

En la [declaración de funciones financieras](https://support.google.com/googleplay/android-developer/answer/13849271?hl=es), revisar «Otro» para la gestión contable personal y de grupos. Describir también el flujo de solicitudes. No marcar ausencia de funciones financieras. No basta el nombre comercial para descartar que Google aplique reglas sobre préstamos o servicios auxiliares. Si la consola no permite describir estos grupos, consultar a soporte con el flujo anterior, los países de distribución y capturas antes de confirmar la clasificación. Revisar la [política de servicios financieros](https://support.google.com/googleplay/android-developer/answer/9876821?hl=es).

## Datos y acceso

- Contrastar el formulario con la [política de privacidad](https://bancasoma.online/privacidad) y la [solicitud de eliminación](https://bancasoma.online/eliminar-cuenta). Comprobar que la política describa también la captura de comprobantes desde Android, imágenes y PDF, además del envío por WhatsApp.
- Validar identificación, datos de contacto, datos financieros, archivos de comprobantes, mensajes, identificadores de cuenta y dispositivo, notificaciones y uso de proveedores. Revisar finalidad, obligatoriedad, conservación y transferencias por categoría. Diferenciar lo procesado localmente, como la biometría, de lo recibido por el servidor. No deducir las respuestas solo de los permisos Android.
- Preparar acceso de revisión con datos ficticios que no dependa de un código WhatsApp personal. La demostración del cliente de desarrollo no está incluida en producción. Probar el recorrido con una instalación limpia y aportar las instrucciones solo en el espacio privado de Play Console.
- Añadir capturas reales de finanzas personales y del grupo con datos ficticios. El icono y la portada no sustituyen las capturas. Revisar los [requisitos de recursos gráficos](https://support.google.com/googleplay/android-developer/answer/9866151?hl=es).
- Confirmar países, público objetivo, anuncios y clasificación de contenido. Revisar las declaraciones de titularidad y los términos aceptados antes del envío.

## Versión 0.11.0 (24)

- Generar con el cliente Firebase de producción para `site.bancasoma.app`. El servidor usa una credencial independiente. Ninguna clave privada debe ir en el paquete.
- La variante de Play permite consultar el estado y la vigencia de los servicios contratados. Excluye la tienda y el envío de comprobantes para comprar servicios digitales. El registro de aportes y pagos de grupos sigue disponible.
- Comprobar en el canal interno la actualización desde la versión publicada, el inicio de sesión, los recordatorios y la apertura de notificaciones con la aplicación cerrada. Usar una cuenta de prueba y verificar el permiso de notificaciones en Android.
- Revisar la declaración de seguridad de los datos para la entrega de avisos por Firebase Cloud Messaging y el acceso a la cuenta de revisión antes de enviarla a Google.

## Versión 0.11.1 (25)

Para la prueba interna, actualizar desde la 0.11.0 (24) sin borrar datos. Usar una cuenta de prueba y comprobar lo siguiente antes de promover la versión.

- Abrir la aplicación en frío, comprobar las cuentas vinculadas y entrar con huella. Verificar que se respeta la primera pestaña elegida.
- Registrar un gasto de prueba y convertir una meta de prueba en deuda. Comprobar que el panel sigue visible durante la actualización y que los importes se conservan al volver a entrar.
- En Caja, abrir el detalle de un movimiento y actualizar los saldos. Volver a Reportes y contrastar el total del mismo período.
- En Préstamos, alternar entre cuotas y solicitudes, abrir un detalle y volver a la lista. Revisar también la búsqueda con el teclado abierto.
- Si la cuenta tiene Mi negocio, alternar entre ventas e inventario, buscar un producto y verificar los datos al regresar.

## Versión 0.11.2 (26)

En la pista interna, actualizar desde 0.11.1 (25) conservando las cuentas vinculadas.

- Probar con cuenta de socio, administrador de grupo y administrador de SOMA. Cambiar de grupo durante una carga lenta y verificar que los datos correspondan al grupo abierto.
- Alternar entre Caja, Préstamos y Reportes. Buscar un socio, limpiar la consulta y comprobar las cuotas y los totales tras actualizar.
- En un grupo con libros de capital, recorrer las metas de intereses y abrir sugerencias. Revisar los retiros pendientes y el historial al cargar otra página.
- Volver a Movimientos y Agenda en Finanzas. Comprobar el orden de los productos publicados en Mi negocio y la recepción de notificaciones con la aplicación cerrada.

## Versión 0.12.0 (27)

En la pista interna, actualizar desde 0.11.2 (26) y comprobar que se mantienen las cuentas vinculadas.

- Con un titular de prueba, abrir Mis finanzas → Desglose → Fondos de SOMA. Comparar el saldo y el historial anterior a la actualización.
- Revisar el total precargado, editar un importe con el teclado abierto y excluir un grupo con cero. Comprobar que se bloquea un exceso.
- Con datos de prueba, confirmar un retiro de dos grupos. Comprobar un ingreso, el desglose y el total bajo gestión. Anularlo y verificar ambos saldos.
- Con una cuenta sin permiso y en modo sin conexión, comprobar que el retiro no está disponible.

## Versión 0.12.1 (28)

- Actualizar desde 0.12.0 (27) y abrir la sesión de prueba para registrar el dispositivo. Verificar que conserva las preferencias y el permiso de Android.
- Con la aplicación cerrada sin forzar la detención, probar un pago y una decisión de préstamo. Comprobar que llega un aviso por evento y que abre el grupo correcto.
- Desactivar una categoría y verificar que deja de llegar. Repetir tras cambiar de cuenta.
- Confirmar que el proceso de compilación verificó Firebase en el archivo final. El código 27 se generó sin ese cliente.
