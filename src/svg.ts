import { iconSize, maxSvgBytes } from './model'

const namespace = 'http://www.w3.org/2000/svg'
const geometry = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'])
const shapes = new Set([...geometry, 'g'])
const presentation = new Set([
  'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity',
  'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity',
])
const attributes = new Set([
  ...presentation, 'd', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
  'width', 'height', 'points', 'transform',
])
const ignored = new Set(['id', 'class', 'role', 'aria-hidden', 'aria-label', 'focusable', 'version'])

function readAttributes(element: Element, root: boolean): Map<string, string> {
  const values = new Map<string, string>()
  for (const { name, value } of element.attributes) {
    if (ignored.has(name) || (root && ['viewBox', 'xmlns', 'preserveAspectRatio', 'x', 'y'].includes(name))) continue
    if (name === 'style') continue
    if (!attributes.has(name) || /[<>\\]|url\s*\(|[{}!]/i.test(value)) {
      throw new Error(`El atributo «${name}» no se admite. Exporta el icono como formas vectoriales simples.`)
    }
    values.set(name, value.trim())
  }
  const style = element.getAttribute('style')
  if (style) {
    for (const entry of style.split(';').filter(value => value.trim())) {
      const [name, value, extra] = entry.split(':').map(part => part.trim())
      if (!presentation.has(name) || !value || extra !== undefined || /[<>\\]|url\s*\(|[{}!]/i.test(value)) {
        throw new Error('El SVG incluye estilos incompatibles. Usa rellenos y trazos directos.')
      }
      values.set(name, value)
    }
  }
  return values
}

function boxFor(root: Element): [number, number, number, number] {
  const viewBox = root.getAttribute('viewBox')?.trim()
  const number = (value: string) => /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?:px)?$/i.test(value) ? Number(value.replace(/px$/, '')) : NaN
  const values = viewBox
    ? viewBox.split(/[\s,]+/).map(value => Number(value))
    : [0, 0, number(root.getAttribute('width') ?? ''), number(root.getAttribute('height') ?? '')]
  if (values.length !== 4 || values.some(value => !Number.isFinite(value) || Math.abs(value) > 1e6) || values[2] < 0.001 || values[3] < 0.001) {
    throw new Error('El SVG necesita un viewBox válido o dimensiones positivas en píxeles.')
  }
  return [values[0], values[1], values[2], values[3]]
}

function paint(value: string | undefined, inherited: string): string {
  if (!value || value === 'inherit') return inherited
  return /^(none|transparent)$/i.test(value) ? 'none' : 'currentColor'
}

export function prepareSvg(source: string): string {
  if (!source.trim() || new TextEncoder().encode(source).length > maxSvgBytes) {
    throw new Error('Selecciona un SVG de hasta 256 KB.')
  }
  const xml = source.replace(/^\s*<\?xml\s[^?]*\?>/i, '')
  if (/<!DOCTYPE|<!ENTITY|<\?/i.test(xml)) throw new Error('El SVG contiene declaraciones incompatibles.')
  const doc = new DOMParser().parseFromString(xml, 'image/svg+xml')
  const root = doc.documentElement
  if (root.localName !== 'svg' || (root.namespaceURI && root.namespaceURI !== namespace) || doc.querySelector('parsererror')) {
    throw new Error('El archivo no es un SVG válido.')
  }

  const [x, y, width, height] = boxFor(root)
  const scale = iconSize / Math.max(width, height)
  const tx = (iconSize - width * scale) / 2 - x * scale
  const ty = (iconSize - height * scale) / 2 - y * scale
  const svg = document.createElementNS(namespace, 'svg')
  svg.setAttribute('width', String(iconSize))
  svg.setAttribute('height', String(iconSize))
  svg.setAttribute('viewBox', `0 0 ${iconSize} ${iconSize}`)
  const frame = document.createElementNS(namespace, 'g')
  frame.setAttribute('transform', `matrix(${scale} 0 0 ${scale} ${tx} ${ty})`)
  svg.append(frame)
  let count = 0
  const painted: SVGGeometryElement[] = []

  function copy(element: Element, target: Element, inheritedFill: string, inheritedStroke: string, depth: number) {
    if (depth > 32 || ++count > 1200) throw new Error('El SVG es demasiado complejo. Simplifica sus capas.')
    const isRoot = element === root
    const name = element.localName
    if (element.namespaceURI && element.namespaceURI !== namespace) throw new Error('El SVG incluye contenido externo.')
    if (['title', 'desc', 'metadata'].includes(name)) return
    if (!isRoot && !shapes.has(name)) throw new Error(`La etiqueta «${name}» no se admite. Convierte el icono a trazados simples.`)
    const values = readAttributes(element, isRoot)
    const fill = paint(values.get('fill'), inheritedFill)
    const stroke = paint(values.get('stroke'), inheritedStroke)
    const output = document.createElementNS(namespace, isRoot ? 'g' : name)
    for (const [attr, value] of values) {
      if (attr === 'fill' || attr === 'stroke' || (isRoot && ['width', 'height'].includes(attr))) continue
      output.setAttribute(attr, value)
    }
    if (geometry.has(name)) {
      output.setAttribute('fill', name === 'line' ? 'none' : fill)
      output.setAttribute('stroke', stroke)
      if (stroke !== 'none' || (name !== 'line' && fill !== 'none')) painted.push(output as SVGGeometryElement)
    }
    target.append(output)
    for (const child of element.children) copy(child, output, fill, stroke, depth + 1)
  }

  copy(root, frame, 'currentColor', 'none', 0)
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none'
  probe.setAttribute('aria-hidden', 'true')
  probe.append(svg)
  document.body.append(probe)
  try {
    if (!painted.some(shape => shape.getTotalLength() > 0)) {
      throw new Error('El SVG no contiene geometría visible.')
    }
    return new XMLSerializer().serializeToString(svg)
  } finally {
    probe.remove()
  }
}
