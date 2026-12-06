# Estado actual — Comic Shop Component Generator

- Actualización del 6 de diciembre de 2026.
- Repositorio público [kdnaskrlos/comic-shop-component-generator](https://github.com/kdnaskrlos/comic-shop-component-generator), rama `main`, versión `0.1.2`. El código inicial fue publicado en `f79ced5`.
- v0.1.2 publicada en GitHub Pages desde `cfdc07c`, commit de integración del [PR #2](https://github.com/kdnaskrlos/comic-shop-component-generator/pull/2).

## Iteración de diagnóstico v0.1.2

- El [workflow de GitHub Pages #47604553517](https://github.com/kdnaskrlos/comic-shop-component-generator/actions/runs/47604553517) completó con éxito la compilación, las pruebas y el despliegue. Las diez pruebas también pasaron en la compilación local de `cfdc07c`.
- Los diez archivos publicados, la raíz y el manifiesto con parámetro de versión devolvieron HTTP 200 sin autenticación y coincidieron byte por byte con la compilación local.
- Evidencia reportada por el propietario. Tras reinstalar v0.1.1 y limpiar la caché, Penpot sigue mostrando «Sin conjuntos compatibles». Funcionan la instalación, los SVG, la vista previa de iconos y los tres tokens por defecto. Se reportan 12 variantes nativas de iconos y 18 de botones que se pueden intercambiar manualmente.
- Implementado un informe local de solo lectura. Compara biblioteca, páginas, contenedores, `Variants.properties`, `variantComponents()`, `variantProps`, capas e instancias y el resultado de los filtros actuales. Captura errores por operación y registra los permisos efectivos como desconocidos.
- Evidencia directa. TypeScript y compilación aprobados, diez pruebas automatizadas aprobadas, comprobación de copia y descarga en Chromium con Penpot simulado. La causa del fallo en el documento real sigue pendiente de su JSON.

## Alcance

Ampliar `Iconos / Navegación` con seis variantes de 24 × 24 px y el conjunto de botones seleccionado con nueve variantes. El nombre nuevo es el valor de la propiedad `Icono` en ambos conjuntos. La detección debe aceptar las 18 variantes de `Navegación / Botón` y preservar las variantes originales.

## Avances comprobados

- `npm run build` verifica TypeScript y produce `dist/` con el manifiesto v2, el código del plugin, el panel y la tipografía local.
- El propietario confirmó en Penpot instalado que la carga de SVG, la revisión previa, ambas vistas y la detección de tokens funcionan. Reportó que `Navegación / Botón` no se ofrecía como plantilla.
- La versión instalada descartaba las coincidencias de Estado y Formato entre iconos diferentes. La corrección identifica cada familia por la propiedad `Icono` y utiliza `LibraryVariantComponent.addVariant`, `setVariantProperty` y `swapComponent` de la API oficial.
- El [PR #1](https://github.com/kdnaskrlos/comic-shop-component-generator/pull/1) incorpora el nombre en las nueve etiquetas, incluidas las ocultas, preselecciona tokens activos y usa los fondos reales por formato en la vista previa. Mantiene la detección de páginas y añade reconciliación de una variante creada sin selección.
- `npm test` pasó cinco pruebas con un editor simulado. Cubren la ampliación de 18 a 27 botones, los textos y sus estilos, la visibilidad, los tokens, las dimensiones, las instancias de 24 × 24 px, la detección entre páginas y la limpieza ante fallos.
- Chromium verificó la carga válida e inválida de SVG, las matrices y los recursos desde una subruta. Con un iframe simulado verificó el desplegable, los tokens preseleccionados, los fondos por formato y la confirmación del lote. Una muestra SVG con estructura CorelDRAW conservó un hueco comprobado por píxeles y se rechazaron scripts, eventos, entidades y hojas externas.

- El workflow manual [GitHub Pages #47602818614](https://github.com/kdnaskrlos/comic-shop-component-generator/actions/runs/47602818614) terminó con éxito. GitHub Actions aprobó la instalación, compilación, pruebas y despliegue. La compilación local del mismo commit confirmó cinco pruebas aprobadas.
- Se verificaron sin autenticación los diez archivos del artefacto publicado, la raíz del sitio y el manifiesto con parámetro de versión. Todos devolvieron HTTP 200 y coincidieron con la salida local. El manifiesto y `plugin.js` respondieron con `Access-Control-Allow-Origin: *`.
- [GitHub Pages](https://kdnaskrlos.github.io/comic-shop-component-generator/) · [Manifiesto de instalación para Penpot](https://kdnaskrlos.github.io/comic-shop-component-generator/manifest.json).

## Actualizar en Penpot

Cierra el plugin. Para una prueba sin caché previa, abre Penpot en una ventana privada nueva, inicia sesión e instala el manifiesto de producción desde el gestor de plugins. Para actualizar el perfil habitual, elimina la entrada anterior del gestor, borra los archivos en caché del navegador y reinstala desde el mismo manifiesto. Confirma que el encabezado muestre `v0.1.2`. En el documento real, abre **Diagnóstico de recursos**, ejecuta el diagnóstico y descarga el JSON. [Gestor de plugins de Penpot](https://help.penpot.app/plugins/getting-started/) · [Caché de recursos](https://help.penpot.app/plugins/deployment/).

## Pendientes y decisiones

- Falta verificar el lote corregido en la biblioteca real de Comic Shop. La publicación anterior y la simulación tienen evidencias independientes.
- Los dos conjuntos deben estar en el archivo editable de origen. El flujo para botones reutiliza una familia completa y conserva Estilo y Color del icono enlazado cuando se reconocen. Una instancia ambigua detiene la validación.
- La skill Project Context v2.0 estaba disponible en el entorno. La skill general de desarrollo mencionada no se encontró entre las skills y archivos accesibles. Queda pendiente contrastar sus convenciones si se aporta su ubicación.
- GitHub Actions es el origen de Pages. El workflow sigue siendo manual. GitHub emitió un aviso de deprecación de Node.js 20 para algunas acciones y las ejecutó en Node.js 24.

## Siguiente paso

Ejecutar el diagnóstico de v0.1.2 en el documento real y compartir el JSON revisado para analizar la causa del fallo de detección.
