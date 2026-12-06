# Estado actual — Comic Shop Component Generator

- Actualización del 6 de diciembre de 2026.
- Repositorio público [kdnaskrlos/comic-shop-component-generator](https://github.com/kdnaskrlos/comic-shop-component-generator), rama `main`, versión `0.1.0`. El código inicial fue publicado en `f79ced5`.
- v0.1.0 publicada en GitHub Pages desde `baa5ae9`. Corrección de conjuntos en la rama local `fix/ampliar-conjuntos-penpot`.

## Alcance

Ampliar `Iconos / Navegación` con seis variantes de 24 × 24 px y el conjunto de botones seleccionado con nueve variantes. El nombre nuevo es el valor de la propiedad `Icono` en ambos conjuntos. La detección debe aceptar las 18 variantes de `Navegación / Botón` y preservar las variantes originales.

## Avances comprobados

- `npm run build` verifica TypeScript y produce `dist/` con el manifiesto v2, el código del plugin, el panel y la tipografía local.
- El propietario confirmó en Penpot instalado que la carga de SVG, la revisión previa, ambas vistas y la detección de tokens funcionan. Reportó que `Navegación / Botón` no se ofrecía como plantilla.
- La versión instalada descartaba las coincidencias de Estado y Formato entre iconos diferentes. La corrección identifica cada familia por la propiedad `Icono` y utiliza `LibraryVariantComponent.addVariant`, `setVariantProperty` y `swapComponent` de la API oficial.
- `npm test` pasó cuatro pruebas con un editor simulado. Cubren la detección de 18 botones, la adición de 6 iconos y 9 botones en los contenedores existentes, la vinculación por metadatos, tokens, duplicados y limpieza de variantes nuevas ante fallos.
- Chromium verificó la carga válida e inválida de SVG, las matrices y los recursos desde una subruta. Con un iframe simulado también verificó el desplegable, los dos destinos de validación y la confirmación del lote.

- El workflow manual [GitHub Pages #47583883439](https://github.com/kdnaskrlos/comic-shop-component-generator/actions/runs/47583883439) terminó con éxito. GitHub Actions ejecutó la instalación, la compilación, las tres pruebas y el despliegue.
- Se verificaron sin autenticación los diez archivos del artefacto publicado, la raíz del sitio y el manifiesto con parámetro de versión. Todos devolvieron HTTP 200 y coincidieron con la salida local. El manifiesto y `plugin.js` respondieron con `Access-Control-Allow-Origin: *`.
- [GitHub Pages](https://kdnaskrlos.github.io/comic-shop-component-generator/) · [Manifiesto de instalación para Penpot](https://kdnaskrlos.github.io/comic-shop-component-generator/manifest.json).

## Pendientes y decisiones

- Falta verificar el lote corregido en la biblioteca real de Comic Shop. La publicación anterior y la simulación tienen evidencias independientes.
- Los dos conjuntos deben estar en el archivo editable de origen. El flujo para botones reutiliza una familia completa y conserva Estilo y Color del icono enlazado cuando se reconocen. Una instancia ambigua detiene la validación.
- La skill Project Context v2.0 estaba disponible en el entorno. La skill general de desarrollo mencionada no se encontró entre las skills y archivos accesibles. Queda pendiente contrastar sus convenciones si se aporta su ubicación.
- GitHub Actions es el origen de Pages. El workflow sigue siendo manual. GitHub emitió un aviso de deprecación de Node.js 20 para algunas acciones y las ejecutó en Node.js 24.

## Siguiente paso

Probar la corrección en una copia editable de la biblioteca de Comic Shop y comprobar que los botones pasan de 18 a 27.
