# Distribución Android de SOMA

La APK se distribuye desde https://bancasoma.online/descargar. Firmar una APK no equivale a que Google haya verificado la identidad de su desarrollador. Verificar su estado en la consola del titular. Para el AAB consultar la sección de Google Play y [las comprobaciones por versión](play/REVISION.md).

## Datos públicos para registrar la aplicación

- Nombre: SOMA.
- Paquete Android: `site.bancasoma.app`.
- Sitio y descarga oficial: https://bancasoma.online/descargar.
- SHA-256 del **certificado de firma** (desde 0.3.3): `6bfc639fed647242fb9f0098819dd16e3c3a390832d96cdc8e5df8664394acb4`.
- Hasta 0.3.2 el certificado era `0db74dc04f7845cd9b5108fa940b8ffbbd211f94de64742d148202f665c83d79`. Esa clave se perdió el 2026-10-23 al reinstalar la PC de desarrollo sin copia, y se creó una nueva: la 0.3.3 no se instala encima de versiones anteriores, hay que desinstalar primero. Si se registra la app ante Google, usar la huella **nueva**.
- La huella del certificado permanece entre versiones; el SHA-256 del archivo APK cambia en cada publicación. No confundir ambos.

## Registro pendiente en Google

1. El titular entra en [Android Developer Console](https://developer.android.com/developer-verification/guides/android-developer-console) con su cuenta de Google y completa la verificación de identidad solicitada.
2. Registra `site.bancasoma.app` y la huella del certificado de arriba.
3. Para acreditar propiedad, la consola puede proporcionar un fragmento o desafío que debe incorporarse en una APK firmada con la clave de SOMA. Implementarlo mediante un plugin de Expo, construir y subir esa APK según las instrucciones de la consola. No puede prepararse ese desafío antes de obtenerlo.
4. Conservar la clave de firma y completar los pasos pendientes de la consola. El registro para distribución externa no exige publicar SOMA en Play Store.

**Estado:** datos y firma preparados; cuenta, identidad, desafío y registro externo pendientes. Nunca subir el almacén de claves ni sus contraseñas. Esta guía no autoriza a abrir una cuenta ni a subir documentos de identidad en nombre del titular.

## Play Protect

El aviso de desarrollador desconocido mostrado por el teléfono no demuestra por sí mismo una clasificación de malware. La nueva APK reduce permisos innecesarios, pero esto no garantiza que desaparezca el aviso. No recomendar desactivar Play Protect. Si Google clasifica la aplicación como dañina, revisar el motivo concreto y seguir el [procedimiento oficial de revisión](https://developers.google.com/android/play-protect/warning-dev-guidance).

## Actualizaciones

Desde 0.1.1, SOMA consulta el manifiesto público al iniciar y al volver al primer plano, con un intervalo de seis horas. Una versión con código Android mayor ofrece novedades, Actualizar y Más tarde. Posponer aplaza esa versión durante 24 horas; una versión posterior puede volver a avisar. La búsqueda manual ignora ese aplazamiento.

Desde 0.2.2 la descarga ocurre dentro de SOMA (módulo `soma-updater`), que verifica tamaño, SHA-256, paquete, versión y que el certificado sea idéntico al de la app instalada antes de abrir el instalador de Android. SOMA no instala aplicaciones silenciosamente. Conservar el mismo paquete y firma permite actualizar la aplicación instalada; por el cambio de clave de 0.3.3, el actualizador de 0.3.2 o anterior no puede instalarla (además, apunta al dominio viejo).

La configuración y los datos servidos por la API se actualizan sin reinstalar la APK. Los cambios incluidos en el binario móvil requieren publicar otra versión. CI comprueba el código móvil, pero no construye ni publica automáticamente APKs.

## Canal Google Play

La descarga de la web conserva su propio instalador. Para Play usar `npm run build:play` desde `mobile/`. El comando prepara una copia temporal con el mismo identificador y versión. Sustituye la consulta de actualizaciones por un enlace a la tienda y compila los módulos nativos de comprobantes, recordatorios, saludo y sonidos. No modifica el proyecto Android de la descarga directa.

Se requiere el entorno de firma descrito en [README.md](README.md), Node 22, JDK 21, Android SDK y `unzip`. Añadir el directorio bin del JDK al PATH. Definir `BUNDLETOOL_JAR` con la ruta absoluta de [bundletool 1.18.3](https://github.com/google/bundletool/releases/tag/1.18.3) verificado. El SHA-256 de bundletool-all-1.18.3.jar es `a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29`. Mantener las credenciales fuera del repositorio. Quitar `SOMA_VARIANT` y `EXPO_PUBLIC_API_URL` antes de compilar.

El AAB, el manifiesto y el mapa privado `mapping-<versionCode>.txt` quedan en `mobile/release/play/`. Revisar los resultados de la ejecución antes de tomar un archivo de esa carpeta. El script no publica en la tienda ni en la web. Incrementar el código de versión respecto a ambos canales en cada entrega nueva.

### Comprobación de la variante de Play

- El proceso activa R8 y la reducción de recursos. Conservar el mapa de cada versión en almacenamiento privado para interpretar fallos. Play Console calcula su propia métrica de ofuscación al procesar el AAB.
- La copia temporal permite rotar la aplicación. Revisar el manifiesto final, abrir la app en vertical y horizontal y probar una ventana de tableta. Comprobar que los botones de pago, los comprobantes y los diálogos queden por encima de la barra de navegación con gestos y con tres botones.
- Revisar las advertencias de borde a borde en el informe del paquete nuevo. Algunas bibliotecas mantienen llamadas para versiones anteriores de Android. Identificar las clases con el mapa de esa misma compilación antes de modificar una dependencia.
- Usar una pista interna para comprobar el inicio de sesión, la vinculación, el regreso desde la cámara y las actualizaciones de Play. Una instalación local desde un AAB permite comprobar el arranque, pero la validación de la tienda requiere instalar desde Play.

### Firma y actualización

Al configurar [Play App Signing](https://developer.android.com/studio/publish/app-signing?hl=es), aportar la clave de firma existente siguiendo el flujo cifrado oficial de la consola para conservar la compatibilidad de las instalaciones directas. Comparar la huella del certificado de firma de aplicación con la que figura arriba. La clave de subida puede ser distinta. Si se registra una clave de subida separada, actualizar la verificación del certificado del AAB en el script antes de usarla.

Antes de promover una versión, probar en una pista de Play la actualización de una instalación anterior y comprobar que se conservan los datos y que «Buscar actualizaciones» abre Google Play. Una instalación local no verifica la firma aplicada por Google ni la entrega desde la tienda.
