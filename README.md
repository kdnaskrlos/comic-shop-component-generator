# Comic Shop — Component Generator

Plugin de Penpot para crear dos conjuntos de variantes nativas a partir de un nombre y dos SVG. El panel funciona en español y empaqueta Plus Jakarta Sans. El proyecto usa TypeScript, Vite y la API oficial de Penpot. Los archivos se procesan en el navegador y los componentes se guardan en el archivo activo de Penpot.

## Instalar y usar

En el gestor de plugins de Penpot, instala el plugin con la URL del `manifest.json` publicado. Abre un archivo de diseño con permisos de edición.

1. Escribe el nombre del icono y carga los SVG de **Contorno** y **Sólido**.
2. Revisa las dos matrices. Abre **Recursos de Penpot** para vincular tokens de color activos o una plantilla de botones.
3. Pulsa **Validar archivos**. Si la revisión confirma el destino y los recursos, pulsa **Generar variantes**.

El plugin crea los conjuntos `Comic Shop / Iconos / <nombre>` y `Comic Shop / Botones / <nombre>` y los deja seleccionados en el lienzo. La revisión detecta rutas coincidentes en las bibliotecas local y conectadas, además de conjuntos coincidentes en la página activa. Una segunda comprobación se ejecuta al generar. Cada lote se agrupa como una operación de Deshacer.

| Conjunto | Propiedades | Combinaciones |
| --- | --- | --- |
| Iconos | Estilo · Contorno, Sólido. Color · Negro, Blanco, Gris. | 6 marcos de 24 × 24 px |
| Botones | Estado · Activo, Inactivo, Hover. Formato · Móvil, Compacto, Extendido. | 9 botones con una instancia vinculada del icono generado |

### SVG y recursos de biblioteca

- Cada SVG admite hasta 256 KB y debe tener `viewBox` válido o dimensiones positivas en píxeles. El plugin conserva las proporciones y centra el área original en 24 × 24 px. Usa trazados, formas básicas, grupos y estilos de relleno y trazo. Convierte primero texto, imágenes, filtros, máscaras, degradados y referencias en trazados simples.
- Los tokens de color provienen de los conjuntos activos del archivo. Puedes vincular los tres colores de icono y, con el estilo inicial, el fondo de cada estado de botón.
- Una plantilla puede proceder de la biblioteca local o de una conectada. Debe tener las nueve combinaciones de `Estado` y `Formato` y una instancia de componente llamada `Icono` de 24 × 24 px en cada variante. El plugin conserva cada botón base como una instancia y reemplaza el icono dentro de ella.
- El estilo inicial asigna iconos sólidos en blanco para **Activo**, gris para **Inactivo** y negro para **Hover**. **Móvil** usa 44 × 44 px y solo icono. **Compacto** y **Extendido** usan 124 × 40 y 192 × 48 px, respectivamente, con la etiqueta editable «Acción». Los estados quedan disponibles como variantes de diseño.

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
