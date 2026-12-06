# Bitácora — Comic Shop Component Generator

## 2026-12-06 — Aceptación definitiva de v0.1.3

- El propietario confirmó en Penpot real que **Pedidos** generó seis variantes de iconos y nueve de botones y que el intercambio de variantes funciona correctamente.
- La v0.1.3 se confirma como versión estable. Esta actualización registra la aceptación en la documentación.

## 2026-12-06 — v0.1.3 publicada en GitHub Pages

- Se integró el [PR #3](https://github.com/kdnaskrlos/comic-shop-component-generator/pull/3) en `64e3db7`. El [workflow #47607138024](https://github.com/kdnaskrlos/comic-shop-component-generator/actions/runs/47607138024) completó la compilación, las 11 pruebas y el despliegue.
- Los diez archivos publicados, la raíz y el manifiesto con parámetro de versión devolvieron HTTP 200. Su contenido coincidió con la compilación de `64e3db7`.

## 2026-12-06 — Corrección de inventario v0.1.3

- El JSON real de Penpot 2.20.0 mostró representantes por conjunto y la biblioteca local repetida entre las conectadas.
- Se deduplicaron bibliotecas y miembros por ID y se adoptó `variantComponents()` para el inventario. Pasaron la compilación y las 11 pruebas, incluida la regresión con 12 iconos y 18 botones.
- La corrección se preparó en `fix/v0.1.3-detection` para revisión.

## 2026-12-06 — v0.1.2 publicada en GitHub Pages

- Se integró el [PR #2](https://github.com/kdnaskrlos/comic-shop-component-generator/pull/2) en `cfdc07c`. El [workflow #47604553517](https://github.com/kdnaskrlos/comic-shop-component-generator/actions/runs/47604553517) aprobó la compilación, las pruebas y el despliegue. La verificación local pasó diez pruebas.
- Los diez archivos, la raíz y el manifiesto con parámetro de versión devolvieron HTTP 200 y coincidieron con la compilación de `cfdc07c`.
- Próximo paso. Ejecutar el diagnóstico en Penpot y analizar el JSON del documento real.

## 2026-12-06 — Diagnóstico de recursos v0.1.2

- El propietario confirmó que v0.1.1 seguía sin detectar las plantillas después de reinstalarla. Se añadió un diagnóstico de solo lectura con resumen, copia y JSON para comparar los datos reales con los filtros existentes.
- Verificado con diez pruebas automatizadas y Chromium simulado. Se mantuvieron las cinco pruebas de regresión de v0.1.1. La causa en el documento real queda por confirmar.
- La rama `fix/v0.1.2-diagnostics` pasa a revisión. La versión publicada continúa siendo v0.1.1.

## 2026-12-06 — v0.1.1 publicada para pruebas controladas

- Se integró el [PR #1](https://github.com/kdnaskrlos/comic-shop-component-generator/pull/1) en `66b9b2f`. El [workflow #47602818614](https://github.com/kdnaskrlos/comic-shop-component-generator/actions/runs/47602818614) completó compilación, pruebas y despliegue. La revisión integrada pasó cinco pruebas en local.
- Los diez archivos públicos, la raíz y el manifiesto con parámetro de versión devolvieron HTTP 200 y coincidieron con la compilación de `66b9b2f`. El manifiesto y el código admiten CORS.
- Se registraron los pasos de reinstalación para evitar la caché anterior. La prueba en la biblioteca real de Comic Shop sigue pendiente.

## 2026-12-06 — Ajustes de revisión de v0.1.1

- Se actualizaron las etiquetas de las nueve variantes, los valores por defecto de tokens, la vista previa por formato y la normalización de SVG de CorelDRAW.
- Se verificó la detección entre páginas y la limpieza de variantes creadas por `addVariant` sin confirmación de selección. Compilación, cinco pruebas simuladas y comprobaciones en Chromium aprobadas.
- Cambios en `fix/v0.1.1` para el [PR #1](https://github.com/kdnaskrlos/comic-shop-component-generator/pull/1). La aceptación de v0.1.1 en la biblioteca real sigue pendiente.

## 2026-12-06 — Ampliación de conjuntos existentes

- Se corrigió el catálogo para agrupar las variantes de botón por Icono, Estado y Formato. Se añaden 6 iconos y 9 botones en sus contenedores existentes mediante la API oficial.
- Compilación, cuatro pruebas con editor simulado y comprobaciones de carga SVG y recursos en Chromium aprobadas. El propietario reportó el comportamiento de v0.1.0 en Penpot. La corrección sigue pendiente de aceptación en la biblioteca real.
- Rama `fix/v0.1.1` para revisión. GitHub Pages sigue sirviendo `baa5ae9`.

## 2026-12-05 — v0.1.0 publicada en GitHub Pages

- Se confirmó GitHub Actions como origen público de Pages y se ejecutó el [workflow #47583883439](https://github.com/kdnaskrlos/comic-shop-component-generator/actions/runs/47583883439) en `baa5ae9`. Resultado `success`.
- Los diez archivos del artefacto, la raíz y el manifiesto con parámetro devolvieron HTTP 200 sin autenticación y coincidieron con la compilación local. El manifiesto y el código del plugin admiten CORS.
- Próximo paso. Probar la generación en Penpot con la biblioteca de Comic Shop.

## 2026-12-05 — Código subido a GitHub

- Se subió `f79ced5` a `main` del repositorio público `kdnaskrlos/comic-shop-component-generator`. La versión sigue en 0.1.0 y volvieron a pasar la compilación y las tres pruebas.
- El workflow quedó visible en GitHub. La API devolvió 403 al activar Pages con la integración.
- Siguiente paso. Elegir GitHub Actions como origen de Pages y comprobar el primer despliegue.

## 2026-12-05 — Publicación solicitada

- Se reconstruyó v0.1.0 en `f79ced5`. Pasaron las tres pruebas y la compilación.
- GitHub denegó la creación para la credencial conectada con 403. La revisión automática bloqueó el inicio de sesión alternativo; no se creó el repositorio ni se ejecutó Pages.
- La publicación se reanuda cuando exista el repositorio autorizado y la conexión de GitHub tenga acceso.

## 2026-12-05 — Candidato inicial 0.1.0

- Se inicializó el repositorio independiente y se implementaron el panel, la validación, las variantes nativas y la integración opcional con recursos de Penpot.
- Compilación, pruebas con editor simulado y comprobación del panel en Chromium aprobadas. La prueba en Penpot quedó pendiente por falta de espacio al preparar la instancia aislada.
- Se configuró la compilación estática para GitHub Pages con lanzamiento manual. El candidato sigue en el repositorio local.
- Próximo paso. Generar un lote de prueba en Penpot con tokens activos y una plantilla existente del sistema.
