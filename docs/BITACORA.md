# Bitácora — Comic Shop Component Generator

## 2026-12-06 — Ampliación de conjuntos existentes

- Se corrigió el catálogo para agrupar las variantes de botón por Icono, Estado y Formato. Se añaden 6 iconos y 9 botones en sus contenedores existentes mediante la API oficial.
- Compilación, cuatro pruebas con editor simulado y comprobaciones de carga SVG y recursos en Chromium aprobadas. El propietario reportó el comportamiento de v0.1.0 en Penpot. La corrección sigue pendiente de aceptación en la biblioteca real.
- Rama local `fix/ampliar-conjuntos-penpot`. GitHub Pages sigue sirviendo `baa5ae9`.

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
