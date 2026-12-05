# Estado actual — Comic Shop Component Generator

- Actualización del 5 de diciembre de 2026.
- Repositorio Git local `comic-shop-component-generator`, rama `main`, candidato `0.1.0`. Consulta `git rev-parse HEAD` para verificar la revisión de esta copia.
- Estado parcial. El candidato compila y las pruebas locales pasan. La aceptación en Penpot y la publicación siguen pendientes.

## Alcance

Crear seis variantes de icono de 24 × 24 px y nueve variantes de botón desde dos SVG. Validar archivos, destino, rutas duplicadas y recursos antes de escribir. Permitir vincular tokens existentes y reutilizar una plantilla de botones.

## Avances comprobados

- `npm run build` verifica TypeScript y produce `dist/` con el manifiesto v2, el código del plugin, el panel y la tipografía local.
- `npm test` verifica en un editor simulado las 15 combinaciones, las instancias vinculadas, la plantilla, la aplicación de tokens, la detección de duplicados, la limpieza ante un SVG rechazado y el rechazo si cambia la página.
- Chromium verificó carga inválida y válida, ambas matrices, vista de 280, 320 y 448 px, presentación clara y recursos locales. Se verificó el artefacto estático servido en una subruta.

## Pendientes y decisiones

- Falta ejecutar el lote dentro de Penpot. La instancia local aislada de Penpot 2.18 no completó la extracción de imágenes por falta de espacio en Docker. La prueba simulada cubre el flujo del plugin y la revisión de código contrastó las llamadas con la API oficial.
- El briefing no identifica tokens o componentes concretos. El candidato expone un selector de recursos y usa tamaños, colores y etiqueta iniciales descritos en el README. Verificar la plantilla y los tokens del sistema de diseño real.
- La skill Project Context v2.0 estaba disponible en el entorno. La skill general de desarrollo mencionada no se encontró entre las skills y archivos accesibles. Queda pendiente contrastar sus convenciones si se aporta su ubicación.
- El workflow de Pages es manual. La publicación y la elección del repositorio remoto requieren autorización.

## Siguiente paso

Validar el candidato en un archivo de prueba de Penpot con una plantilla y tokens del sistema Comic Shop.
