# Estado actual — Comic Shop Component Generator

- Actualización del 5 de diciembre de 2026.
- Repositorio público [kdnaskrlos/comic-shop-component-generator](https://github.com/kdnaskrlos/comic-shop-component-generator), rama `main`, versión `0.1.0`. El código inicial fue publicado en `f79ced5`.
- Estado parcial. El código está en GitHub y las pruebas locales pasan. El despliegue espera la activación de GitHub Pages.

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
- GitHub reconoció el workflow `GitHub Pages` en `main`. La API devolvió 403 al intentar activar Pages con la integración. La cuenta propietaria debe elegir GitHub Actions como origen de Pages.

## Siguiente paso

Comprobar que GitHub Actions es el origen de Pages, ejecutar el workflow y verificar el manifiesto y todos los recursos publicados.
