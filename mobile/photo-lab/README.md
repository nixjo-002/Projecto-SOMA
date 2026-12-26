# SOMA · Foto local

## Versión 0.7 · Mejorar

Pulsa **Mejorar** después de abrir la foto. El editor empieza en **Profesional** al 100 %. **Natural** conserva más textura del fondo, **Profesional** concentra el contraste en el producto y **Editorial** acentúa la luz lateral y oscurece el fondo. La dirección de la luz se simula con un gradiente. El desenfoque varía de arriba abajo según la posición del producto. El editor no mide la distancia real.

- **Intensidad** mezcla la imagen de partida con el acabado. Al soltar la barra se prepara el PNG a resolución de trabajo. El editor reutiliza el efecto para cambiar la intensidad sin ejecutar otra vez el modelo.
- **Desliza la foto** para comparar el original a la izquierda con la edición a la derecha. La división aparece solo en pantalla. [Ver el comparador](../../docs/mi-negocio/comparador-enfoque.png).
- **Formato** ofrece la foto completa y los encuadres 1:1, 4:5 o 9:16 que contienen la silueta detectada con un margen de seguridad. Si detecta un marco blanco, conserva el encuadre que lo incluye. Se intenta proteger el marco y los sellos redondos en las esquinas superiores. Revisa las letras y adornos antes de exportar.
- **Retocar** corrige zonas mal identificadas. Si el formato deja de admitir el producto después de un retoque, el editor vuelve a la foto completa.

La prueba local de sets.sh verifica los tres acabados, la mezcla al 0, 50 y 100 %, el marco con sello, el tamaño del recorte y la exclusión de formatos estrechos. En el emulador se comprobó además la exportación a 600 × 600 de la taza en Editorial al 70 % con el comparador abierto.


Piloto independiente para Android 9 o posterior. Se instala como `site.bancasoma.photolab` con firma local de prueba. La APK ARM64 mide 11,1 MiB en esta compilación. El tamaño incluye el modelo de 4,36 MiB, el motor, la interfaz y el ejemplo. El incremento en la app Expo queda por medir.

Pulsa **Elegir foto** y selecciona un archivo local. Elige el acabado según lo que quieras mostrar.

- **Antes** muestra el original. **Escena** ajusta la luz y corrige suavemente el balance de blancos a partir de las luces casi neutras, sin recortar la foto.
- **Crema**, **Salvia** y **Noche** centran el producto, ajustan la luz de los tonos medios y añaden una sombra y un fondo degradado. **PNG** conserva el encuadre y la transparencia del recorte. Desactiva Nitidez si quieres mantener los colores sin ajustes.
- Desde cualquiera de los recortes, pulsa **Retocar**. Usa **Recuperar** sobre el original tenue para devolver detalles o **Borrar** para retirar restos del fondo. Ajusta el diámetro con la barra. **Deshacer** revierte el trazo más reciente. **Cancelar** descarta los trazos de esa sesión. **Aplicar** recalcula el encuadre y conserva la máscara al cambiar de fondo.

 **Guardar PNG** abre el selector de destino de Android. Elige almacenamiento local para trabajar sin conexión. La app carece de permiso de Internet. Los proveedores de documentos externos pueden sincronizar archivos por su cuenta.

La vista se ajusta al panel. Los modos originales conservan la proporción de la foto, con un máximo de 2560 píxeles en el lado largo. Guarda antes de girar el teléfono o cerrar la app, pues el piloto mantiene la edición en memoria.

## Versión 0.6 · Enfoque

Pulsa **Enfoque** para suavizar el fondo original y realzar el contraste local del producto. **Nitidez** permite desactivar el realce de textura. **Retocar** permite recuperar o borrar zonas de la máscara. Comprueba los contornos al 100 %, especialmente en letras, asas y adornos delgados. La máscara automática puede omitir partes del producto o firmas ya impresas en la foto.

## Versión 0.5 · Producto

Cada foto se abre en **Producto**, con el encuadre completo y nitidez suave. El ajuste realza los cambios de luminosidad que ya existen en la imagen, con un límite de 15 niveles por canal y sin sobrepasar los extremos de luminosidad vecinos. Desmarca **Nitidez** para comparar con el archivo decodificado. El editor vuelve a calcular cada versión desde la foto o el recorte base, sin acumular filtros.

Pulsa **Ver 100 %** y arrastra la imagen para revisar los detalles a escala de un píxel de la exportación por píxel de pantalla. El modelo de recorte se carga cuando eliges por primera vez un modo que lo necesita. El refinamiento del borde usa la foto a resolución de trabajo y los colores de la vecindad de la máscara. Una advertencia señala los recortes dudosos y las ampliaciones superiores al 30 % en los cinco escenarios. Una foto desenfocada o un objeto pequeño pueden seguir sin detalle suficiente.

La prueba de etiqueta usa la [misma foto de perfume a 2000 × 2874](https://images.unsplash.com/photo-1541643600914-78b084683601?w=2000&q=85&fm=jpg) en los dos motores Android. La exportación de mármol pasa de 1440 × 1440 a 2560 × 2560. A la izquierda se amplía la etiqueta anterior al tamaño de la nueva, a la derecha se muestra la nueva a escala 1:1. Las dos proceden del mismo JPEG.

![Comparación de la etiqueta](../../docs/mi-negocio/detalle-etiqueta.png)

[Resultados de instrumentación](measurements-detail.txt). El script sets.sh añade una foto grande y comprueba que el ajuste conserva los colores uniformes y la transparencia total. Los tiempos de detalle miden el filtro sobre la imagen decodificada, sin escritura del PNG. Las siguientes secciones documentan las versiones anteriores.

## Versión 0.4 · Madera, mármol y marca

Elige **Madera** para una mesa de cafetería con luz lateral o **Mármol** para una superficie clara con reflejo. Ambas escenas proyectan una sombra difusa a partir del recorte. Los fondos vacíos se generaron con ImageGen y se incluyen como WebP en la APK. El teléfono realiza el resto del proceso sin conexión.

1. Abre uno de los cinco escenarios cuadrados y pulsa **Mi marca → Crear marca**.
2. Escribe el nombre, elige el color de acento o introduce un valor hexadecimal de seis dígitos con #. Añade el logo desde el dispositivo. Activa **Solo logotipo** si el archivo ya incluye el nombre.
3. Prueba el fondo oscuro y la posición inferior. La vista previa de la firma usa el borde correspondiente de tu imagen. Pulsa **Aplicar** y revisa el resultado antes de guardar.
4. Para cambiar de negocio pulsa **Marca ✓**. Puedes seleccionar otro perfil, editar la marca activa o elegir **Sin marca**. Al cerrar el editor los perfiles quedan guardados y la próxima sesión empieza sin firma.

El perfil del piloto es local al dispositivo. No se sincroniza con el catálogo de SOMA. El editor guarda una copia del logo de hasta 384 píxeles por lado. El botón **PNG** mantiene la transparencia sin firma. Para exportar la composición firmada usa **Guardar PNG** desde el escenario.

![Ejemplos en Madera y Mármol con nombres ficticios](../../docs/mi-negocio/marca-escenarios.webp)

La luz de la foto original sigue influyendo en la composición. En los panqueques queda una mancha que se puede quitar con **Retocar → Borrar**. El tapón transparente conserva parte del fondo azul. Las marcas de ejemplo son ficticias.

[Configurar la firma](../../docs/mi-negocio/marca-firma.png) · [Vista en mármol](../../docs/mi-negocio/marca-marmol.png) · [Ejemplo de exportación y acabado sin firma](../../docs/mi-negocio/marca-portada.webp)

La prueba local con `./sets.sh` comprueba 15 composiciones y seis variantes con firma. También valida el aislamiento y el borrado de perfiles, el logo horizontal y la posición de la firma. [Registro de la versión 0.4](measurements-brands.txt). Los tiempos incluyen la composición del fondo, sin contar segmentación, firma ni escritura del archivo.


## Versión 0.3 · Estudio cuadrado

Selecciona **Mañana** para luz cálida de ventana, **Perla** para un pedestal nacarado o **Arcilla** para una pared con arco. Los tres exportan un cuadrado cuyo lado corresponde al mayor de la foto decodificada, con un máximo de 1440 px. El editor reutiliza el recorte, ajusta la escala y sitúa la sombra según la parte inferior de la silueta. Conserva el color del producto sin aplicar una curva de luz adicional. Un objeto pequeño puede perder nitidez al ampliarse.

![Selección de las tres escenas](../../docs/mi-negocio/estudio-seleccion.webp)

En los panqueques se usó **Retocar → Borrar** para retirar la mancha del lado derecho. El perfume y la taza muestran el resultado automático. Las superficies transparentes pueden conservar reflejos del fondo original. [Ver el editor](../../docs/mi-negocio/estudio-interfaz.png) y [comparar los nueve resultados automáticos](../../docs/mi-negocio/estudio-movil.webp).

Para repetir el ensayo ejecuta `./sets.sh` con el mismo entorno que el resto de pruebas. Descarga al equipo las fotos de [panqueques](https://images.pexels.com/photos/376464/pexels-photo-376464.jpeg?auto=compress&cs=tinysrgb&w=900), [perfume](https://images.unsplash.com/photo-1541643600914-78b084683601?w=900&q=85&fm=jpg) y [taza](https://images.pexels.com/photos/1566308/pexels-photo-1566308.jpeg?auto=compress&cs=tinysrgb&w=900). Los PNG se generan dentro del emulador y se copian a `build/sets`. Vuelve a instalar la variante de vista previa al terminar.

La prueba verifica el formato cuadrado, una esquina opaca y que el recorte no cambie al generar los tres estilos. [Registro de la prueba](measurements-sets.txt) con foto, estilo, tiempo en ms, ancho y preferencia por Escena. La composición tardó entre 31 y 66 ms (mediana de 39 ms). Se midió una vez por combinación, sin incluir segmentación, interfaz ni escritura del PNG.

## Versión 0.2

De izquierda a derecha se ven el original, el recorte automático y la solución. Arriba recuperamos el asa con un trazo sobre la foto original. Abajo se compara el fallo del piloto anterior con la selección automática de Escena para la vitrina.

![Taza y vitrina](../../docs/mi-negocio/escena-retoque.webp)

La máscara se suaviza según la similitud de color en una ventana de 5 × 5. Se elige Escena si la cobertura queda fuera de 2,5–94 % o si la cantidad de píxeles con valores de máscara entre 0,2 y 0,8 supera el 42 % del número de píxeles visibles. Este cociente puede superar 1. Son umbrales experimentales. Conviene revisar siempre la vista previa.

### Comparación de los modelos

| Medida en el emulador | [Compacto](measurements-compact.txt) | [Completo](measurements-full.txt) |
| --- | ---: | ---: |
| Pesos | 4,36 MiB | 167,84 MiB |
| Primera foto incluida la carga | 567 ms | 1220 ms |
| Mediana de las otras 14 | 379 ms | 971 ms |
| Máximo observado de memoria PSS | 287 MiB | 411 MiB |

Mismo emulador y protocolo de la medición inicial. Para comparar se fuerza el fondo Crema incluso en la vitrina. Cada registro marca en la columna scene si la interfaz habría preferido Escena. La exportación de Escena y las pruebas de pincel se realizan fuera del intervalo cronometrado. La carga del equipo anfitrión varió durante la prueba. Los tiempos orientan la elección del modelo y pueden variar en un teléfono.

Arriba se ve el compacto y abajo el completo. El segundo elimina mejor los restos alrededor del reloj y los panqueques. Ambos pierden el asa y fallan al separar la vitrina. El piloto incluye únicamente el compacto.

![Recortes por modelo](../../docs/mi-negocio/modelos-android.webp)

## Resultados de la versión 0.1

Arriba están las fotos originales y abajo las composiciones del dispositivo en Crema.

![Comparación de cinco productos](../../docs/mi-negocio/prueba-recorte-android.webp)

Fotos de Pexels en orden de izquierda a derecha

- [Reloj](https://www.pexels.com/photo/190819/). Queda parte del fondo junto a la correa.
- [Vitrina](https://www.pexels.com/photo/205961/). El modelo conserva solo parte del grupo y deja zonas semitransparentes.
- [Panqueques](https://www.pexels.com/photo/376464/). El contorno conserva una mancha lateral.
- [Café](https://www.pexels.com/photo/414645/). Centra la taza pero pierde el asa.
- [Cámara](https://www.pexels.com/photo/90946/). Buena separación en fondo claro. Sobre Noche se aprecia un halo fino.

Se recomienda ofrecer el recorte como opción con comparación previa y conservar siempre el original. La cobertura mide la fracción de la máscara por encima del 50 % de opacidad. Una cobertura intermedia también puede corresponder a un recorte malo.

### Medición inicial

Emulador Pixel 7, Android 15 x86_64, 4 núcleos virtuales, 2 GiB de RAM. Tres pasadas en orden fijo sobre cinco JPEG de 900 px de ancho. Una sesión de CPU con dos hilos de cálculo. [Registro de la primera tanda](measurements.txt). La repetición produjo cinco PNG idénticos.

| Métrica | Resultado |
| --- | ---: |
| Carga del motor y del modelo | 59 ms |
| Primera foto, incluida carga, decodificación y composición | 627 ms |
| Siguientes 14 fotos, mediana con decodificación y composición | 370 ms |
| PSS inicial del proceso de medición | 16 MiB |
| PSS máxima observada durante la prueba | 290 MiB |
| PSS al cerrar la sesión | 65 MiB |

La instrumentación mide el motor aparte de la pantalla y excluye el selector y la escritura del PNG. Muestrea la memoria proporcional del proceso cada 30 ms aproximadamente y puede omitir picos breves. La interfaz muestra la duración hasta obtener la máscara aplicada, sin componer el fondo. Se verificó manualmente la exportación de la cámara en PNG de 900 × 596 con esquinas transparentes y el mismo SHA-256 del JPEG de origen.

Antes de integrar en SOMA falta medir con la app completa en dispositivos ARM64 de gama media y baja, incluyendo fotos grandes, memoria, batería y temperatura. También falta validar con fotos propias de negocios y bordes difíciles.

## Repetir la prueba

Desde este directorio, con JDK 21, Android SDK 36, Build Tools 36.0.0, platform-tools, Bash, curl, zip, unzip y sha256sum. Define JAVA_HOME y ANDROID_HOME. La primera compilación descarga dependencias al equipo y verifica los binarios. La clave local de prueba se genera en la caché del usuario.

```sh
./build.sh
adb -s emulator-5554 install -r build/soma-foto-preview-x86_64.apk
# En un emulador de ensayo x86_64, reemplaza solo el piloto por la variante instrumentada
ANDROID_SERIAL=emulator-5554 ./benchmark.sh
# Para comparar, el equipo descarga el modelo completo de 168 MiB solo para el ensayo
ANDROID_SERIAL=emulator-5554 ./benchmark.sh full
# Restaura la vista previa sin instrumentación
adb -s emulator-5554 install -r build/soma-foto-preview-x86_64.apk
```

La variante para teléfono es `build/soma-foto-preview-arm64-v8a.apk`. El script de medición descarga los ejemplos públicos en el equipo, los copia por ADB y guarda los resultados en `build/results`. Las fotos y binarios quedan fuera de Git.

El motor usa [ONNX Runtime](https://onnxruntime.ai/docs/get-started/with-java.html) 1.22.0 y [U²-Net compacto](https://github.com/xuebinqin/U-2-Net) distribuido por [rembg](https://github.com/danielgatis/rembg/blob/main/rembg/sessions/u2netp.py). El modelo estima el objeto destacado a 320 × 320. La APK incluye licencias y avisos en assets. Revisar los derechos de distribución de los pesos antes de publicar.
