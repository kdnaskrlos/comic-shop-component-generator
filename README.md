# Comic Shop — Component Generator

Plugin de Penpot para ampliar dos conjuntos de variantes nativas a partir de un nombre y dos SVG. El panel funciona en español y empaqueta Plus Jakarta Sans. El proyecto usa TypeScript, Vite y la API oficial de Penpot. Los archivos se procesan en el navegador y los componentes se guardan en el archivo activo de Penpot.

## Instalar y usar

En el gestor de plugins de Penpot, instala el plugin con la URL del `manifest.json` publicado. Abre el archivo de biblioteca que contiene los conjuntos y comprueba que tienes permisos de edición.

1. Escribe el nombre del icono y carga los SVG de **Contorno** y **Sólido**.
2. Revisa las dos matrices. Abre **Recursos de Penpot** para elegir el conjunto de botones y, si corresponde, asignar tokens de color activos a los iconos.
3. Pulsa **Validar archivos**. Si la revisión confirma el destino y los recursos, pulsa **Generar variantes**.

El nombre se añade como un valor de **Icono** en los conjuntos existentes y sustituye el texto de las etiquetas de los nueve botones, incluidas las ocultas. Penpot conserva el estilo uniforme y los tokens, la alineación y la visibilidad de cada etiqueta. La validación rechaza nombres presentes en cualquiera de los dos destinos y se repite al generar. Penpot puede abrir las páginas de los conjuntos y vuelve a la página inicial al terminar.

| Conjunto | Propiedades | Variantes nuevas por icono |
| --- | --- | --- |
| `Iconos / Navegación` | Icono · Estilo · Color | 6 marcos de 24 × 24 px con Contorno y Sólido en Negro, Blanco y Gris |
| `Navegación / Botón` o conjunto seleccionado | Icono · Estado · Formato | 9 botones con Activo, Inactivo y Hover en Móvil, Compacto y Extendido |

### SVG y recursos de biblioteca

- Cada SVG admite hasta 256 KB y debe tener `viewBox` válido o dimensiones positivas en píxeles. El plugin conserva las proporciones y centra el área original en 24 × 24 px. Usa trazados, formas básicas, grupos y estilos de relleno y trazo. El normalizador de CorelDRAW elimina declaraciones de exportación, metadatos y definiciones de estilo, aplica clases simples y conserva los trazados, las transformaciones y las reglas de relleno. Rechaza entidades XML, referencias externas y scripts. Convierte primero texto, imágenes, filtros, máscaras, degradados y referencias en trazados simples.
- Los tokens de color provienen de los conjuntos activos del archivo. Si están activos, se preseleccionan `color.negro`, `color.blanco` y `nav.icono.inactivo`. Puedes sustituirlos desde el panel. La vista previa de botones muestra el fondo y el texto de cada variante de la plantilla, y distingue el fondo Activo de Móvil de los formatos de escritorio cuando son distintos.
- El conjunto de botones debe ofrecer las nueve combinaciones de `Estado` y `Formato` para un mismo valor de `Icono`. Las 18 variantes de `Inicio` y `Avisos` se detectan como dos familias dentro de un único conjunto.
- El plugin identifica la instancia por su vínculo a `Iconos / Navegación`. Si el vínculo apunta a otra fuente, intenta resolver una instancia única por sus metadatos, su nombre o sus dimensiones. Conserva el estilo y el color de la variante vinculada cuando los reconoce. Si quedan varias candidatas indistinguibles o el botón solo contiene trazados sin una instancia identificable, la validación detiene el lote antes de escribir. También comprueba que cada botón tenga una etiqueta identificable de estilo uniforme.
- Las bibliotecas conectadas se identifican en el catálogo. Para añadir variantes, abre el archivo que contiene los dos conjuntos originales.

## Diagnóstico de recursos en v0.1.2

1. Abre la compilación v0.1.2 en el archivo que contiene los dos conjuntos. Comprueba la versión en el encabezado.
2. Abre **Diagnóstico de recursos** y pulsa **Ejecutar diagnóstico**. Puedes hacerlo aunque el selector de plantillas esté vacío y sin cargar SVG.
3. Revisa el resumen y pulsa **Descargar diagnóstico JSON** o **Copiar diagnóstico**. Si Penpot limita el portapapeles, el panel permite seleccionar el informe para copiarlo a mano.

El informe contrasta el inventario local y conectado, los Boards que la API reconoce como conjuntos, las respuestas de `Variants` y los filtros del catálogo. Los árboles muestran los vínculos y textos de variantes, incluidos los ocultos. La consulta conserva la página, selección, componentes y tokens. La descarga y el portapapeles operan en el navegador. El JSON contiene nombres, identificadores internos y texto de la biblioteca. Revisa el archivo antes de compartirlo.

En la API pública, la pertenencia a la biblioteca local no demuestra que la sesión tenga permiso efectivo de edición. Las páginas de bibliotecas conectadas también pueden quedar sin identificar. Consulta [el plan maestro](docs/PLAN_MAESTRO.md) para el alcance de esta versión y el procedimiento de análisis.

## Desarrollo y publicación

Requiere Node.js 22.12 o posterior. En este repositorio, el flujo de GitHub Pages utiliza Node.js 24.

```sh
npm ci
npm run build
npm test
npm run preview -- --port 3000 --strictPort
```

Para probar el plugin desde Penpot en el mismo equipo, instala `http://localhost:3000/manifest.json`. Al abrir esa URL base directamente en un navegador puedes probar la carga, la vista previa y la validación local de los SVG.

En GitHub, configura **Settings → Pages → Build and deployment → Source → GitHub Actions** y ejecuta manualmente el workflow **GitHub Pages**. El artefacto publicado es `dist/` y conserva rutas relativas. Instala usando `https://<cuenta>.github.io/<repositorio>/manifest.json`.

[API oficial de plugins](https://doc.plugins.penpot.app/) · [Guía de instalación de Penpot](https://help.penpot.app/plugins/getting-started/) · [Licencia de Plus Jakarta Sans](public/OFL-Plus-Jakarta-Sans.txt)

## Contexto persistente

Consulta [el estado actual](docs/ESTADO_ACTUAL.md) y [la bitácora](docs/BITACORA.md) antes de retomar el desarrollo.
