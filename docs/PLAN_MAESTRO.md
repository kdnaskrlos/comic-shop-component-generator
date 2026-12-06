# Plan maestro — Comic Shop Component Generator

## Estado y objetivo

La v0.1.3 está publicada y aceptada como versión estable. El diagnóstico real de Penpot 2.20.0 mostró un representante por conjunto en `Library.components` y la biblioteca local repetida en `library.connected`. La v0.1.3 prioriza la biblioteca local y usa los miembros únicos de `Variants.variantComponents()` antes de aplicar los mismos filtros.

| Recurso reportado | Página | Inventario esperado |
| --- | --- | --- |
| Iconos / Navegacion | Sistema de diseño - Iconos | 12 variantes. Icono × Estilo × Color. Marcos de 24 × 24 px. |
| Navegación / Botón | Pruebas de componentes | 18 variantes. Estado × Formato × Icono. Móvil 64 × 64 px, Compacto 56 × 44 px y Extendido 224 × 44 px. Instancias anidadas de 24 × 24 px. |

## Revisión técnica de v0.1.2

| Etapa | Comportamiento de v0.1.1 y evidencia que captura el informe |
| --- | --- |
| `variantSets()` | Recorre `Library.components` e incorpora miembros después de `isVariant()` y `component.variants`. El informe contrasta ese recorrido con `Page.findShapes` y con miembros devueltos por `Variants.variantComponents()`. |
| `hasProperties()` | Usa `Variants.properties` y exige exactamente tres nombres normalizados. Se registra el tipo de colección, su orden observado y los nombres inesperados o faltantes. |
| `buttonTemplates()` | Usa `variantProps` por variante. El informe muestra si se pudo agrupar por Icono, qué Estados y Formatos se reconocieron y qué combinaciones faltan o se repiten. |
| `templateFamily()` y `pickSlot()` | Leen la instancia principal y buscan una instancia anidada identificable. Se registran las candidatas, los identificadores de los vínculos, la selección de familia y las etiquetas visibles u ocultas. |
| `readCatalog()` | Ejecuta el recorrido real y prepara las muestras del panel. El informe distingue el resultado real, un conjunto rechazado por los filtros y un error al construir el catálogo. |
| `preflight()` | El informe reproduce los controles estructurales de biblioteca, páginas, iconos y etiquetas. El nombre nuevo, los SVG y los tokens seleccionados se comprueban en la validación de generación. |

El código oficial de Penpot 2.18.0 obtiene `Variants.properties` de un agregado, mientras que `variantProps` se construye por miembro. Los mocks controlan el orden y suelen entregar colecciones completas. El JSON permite comprobar si el documento real coincide con ese modelo. `mainInstance()` puede carecer de un resultado accesible y las páginas del archivo actual no identifican necesariamente los componentes conectados. Los permisos del manifiesto no prueban los permisos efectivos de edición. [API oficial](https://doc.plugins.penpot.app/interfaces/LibraryVariantComponent) · [Implementación de biblioteca de Penpot 2.18.0](https://github.com/penpot/penpot/blob/2.18.0/frontend/src/app/plugins/library.cljs)

## Aceptación y continuidad

- **Cerrada el 6 de diciembre de 2026.** El propietario confirmó en Penpot real que **Pedidos** generó seis variantes de iconos y nueve de botones y que el intercambio de variantes funciona correctamente.
- La compilación y las 11 pruebas automatizadas pasaron. La regresión verificó el reconocimiento del inventario de 12 variantes de iconos y 18 de botones antes de ampliar los conjuntos.
- La v0.1.3 queda como referencia estable del generador.
