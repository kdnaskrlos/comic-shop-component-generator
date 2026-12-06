import { iconSize, maxSvgBytes } from './model'

const namespace = 'http://www.w3.org/2000/svg'
const geometry = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'])
const shapes = new Set([...geometry, 'g'])
const presentation = new Set([
  'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity',
  'clip-rule', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity',
])
const attributes = new Set([
  ...presentation, 'd', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
  'width', 'height', 'points', 'transform',
])
const ignored = new Set(['id', 'class', 'role', 'aria-hidden', 'aria-label', 'focusable', 'version'])

const nonRendering = new Set(['shape-rendering', 'text-rendering', 'image-rendering', 'color-rendering'])
const metadataNames = new Set(['title', 'desc', 'metadata'])
const safeDoctype = /<!DOCTYPE\s+svg\s+PUBLIC\s+(["'])-\/\/W3C\/\/DTD SVG 1\.[01]\/\/EN\1\s+(["'])https?:\/\/www\.w3\.org\/Graphics\/SVG\/1\.[01]\/DTD\/svg1[01]\.dtd\2\s*>/i
const unsafeValue = /[<>\\{}!]|url\s*\(/i

type Rule = { name: string; values: Map<string, string> }

function declarations(css: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const entry of css.split(';').filter(value => value.trim())) {
    const [name, value, extra] = entry.split(':').map(part => part.trim())
    if (!value || extra !== undefined || unsafeValue.test(value) || (!presentation.has(name) && !nonRendering.has(name))) {
      throw new Error('El SVG incluye estilos incompatibles. Usa rellenos y trazos directos.')
    }
    if (presentation.has(name)) values.set(name, value)
  }
  return values
}

function classRules(root: Element): Rule[] {
  const rules: Rule[] = []
  for (const element of root.getElementsByTagName('style')) {
    if (element.namespaceURI !== namespace && element.namespaceURI !== null) throw new Error('El SVG incluye estilos externos.')
    const css = (element.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '').trim()
    const rule = /\s*\.([a-zA-Z_][\w-]*)\s*\{([^{}]*)\}/gy
    while (rule.lastIndex < css.length) {
      const match = rule.exec(css)
      if (!match) throw new Error('El SVG requiere estilos de clase simples, sin referencias externas.')
      rules.push({ name: match[1], values: declarations(match[2]) })
    }
  }
  return rules
}

function readAttributes(element: Element, root: boolean, rules: Rule[]): Map<string, string> {
  const values = new Map<string, string>()
  for (const { name, value, namespaceURI } of element.attributes) {
    if (ignored.has(name) || nonRendering.has(name) || name === 'xml:space'
      || (namespaceURI === 'http://www.w3.org/2000/xmlns/' && /^https?:\/\/www\.corel\.com\/coreldraw\//i.test(value))
      || (root && ['viewBox', 'xmlns', 'xmlns:xlink', 'preserveAspectRatio', 'x', 'y'].includes(name))) continue
    if (name === 'style') continue
    if (!attributes.has(name) || unsafeValue.test(value)) {
      throw new Error(`El atributo «${name}» no se admite. Exporta el icono como formas vectoriales simples.`)
    }
    values.set(name, value.trim())
  }
  const classes = new Set((element.getAttribute('class') ?? '').split(/\s+/))
  for (const rule of rules) {
    if (classes.has(rule.name)) for (const [name, value] of rule.values) values.set(name, value)
  }
  for (const [name, value] of declarations(element.getAttribute('style') ?? '')) values.set(name, value)
  return values
}

function boxFor(root: Element): [number, number, number, number] {
  const viewBox = root.getAttribute('viewBox')?.trim()
  const units = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, pt: 96 / 72, pc: 16 }
  const number = (value: string) => {
    const match = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(px|mm|cm|in|pt|pc)?$/i.exec(value.trim())
    return match ? Number(match[1]) * units[(match[2]?.toLowerCase() ?? 'px') as keyof typeof units] : NaN
  }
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
  const xml = source.replace(/^\s*<\?xml\s[^?]*\?>/i, '').replace(safeDoctype, '')
  if (/<!DOCTYPE|<!ENTITY|<\?/i.test(xml)) throw new Error('El SVG contiene declaraciones incompatibles.')
  const doc = new DOMParser().parseFromString(xml, 'image/svg+xml')
  const root = doc.documentElement
  if (root.localName !== 'svg' || (root.namespaceURI && root.namespaceURI !== namespace) || doc.querySelector('parsererror')) {
    throw new Error('El archivo no es un SVG válido.')
  }

  const rules = classRules(root)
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

  function copy(element: Element, target: Element, inherited: Map<string, string>, depth: number) {
    if (depth > 32 || ++count > 1200) throw new Error('El SVG es demasiado complejo. Simplifica sus capas.')
    const isRoot = element === root
    const name = element.localName
    if (element.namespaceURI && element.namespaceURI !== namespace) throw new Error('El SVG incluye contenido externo.')
    if (metadataNames.has(name) || name === 'style') return
    if (name === 'defs') {
      if ([...element.children].some(child => !metadataNames.has(child.localName) && child.localName !== 'style')) {
        throw new Error('El SVG contiene definiciones vectoriales que necesitan convertirse a trazados simples.')
      }
      return
    }
    if (!isRoot && !shapes.has(name)) throw new Error(`La etiqueta «${name}» no se admite. Convierte el icono a trazados simples.`)
    const values = readAttributes(element, isRoot, rules)
    const effective = new Map(inherited)
    for (const [attr, value] of values) if (presentation.has(attr) && attr !== 'opacity' && value !== 'inherit') effective.set(attr, value)
    const output = document.createElementNS(namespace, isRoot ? 'g' : name)
    for (const [attr, value] of values) {
      if ((presentation.has(attr) && attr !== 'opacity') || (isRoot && ['width', 'height'].includes(attr))) continue
      output.setAttribute(attr, value)
    }
    if (geometry.has(name)) {
      for (const [attr, value] of effective) if (attr !== 'fill' && attr !== 'stroke') output.setAttribute(attr, value)
      const fill = paint(effective.get('fill'), 'currentColor')
      const stroke = paint(effective.get('stroke'), 'none')
      output.setAttribute('fill', name === 'line' ? 'none' : fill)
      output.setAttribute('stroke', stroke)
      if (stroke !== 'none' || (name !== 'line' && fill !== 'none')) painted.push(output as SVGGeometryElement)
    }
    target.append(output)
    for (const child of element.children) copy(child, output, effective, depth + 1)
  }

  copy(root, frame, new Map(), 0)
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none'
  probe.setAttribute('aria-hidden', 'true')
  probe.append(svg)
  document.body.append(probe)
  try {
    if (!painted.some(shape => shape.getTotalLength() > 0)) {
      throw new Error('El SVG no contiene geometría visible.')
    }
    const result = new XMLSerializer().serializeToString(svg)
    if (result.length > maxSvgBytes * 2) throw new Error('El SVG normalizado es demasiado complejo. Simplifica sus capas.')
    return result
  } finally {
    probe.remove()
  }
}
