import type { Board, Fill, Group, LibraryVariantComponent, Page, Shape, Text, TokenColor, Variants } from '@penpot/plugin-types'
import {
  buttonDefaults, buttonKey, buttonVariants, colors, iconSize, iconVariants, key, maxSvgBytes, palette, pathKey,
  styles, validateName, type ButtonSample, type Catalog, type Draft, type IconColor, type IconStyle,
} from './model'
import { colorize } from './paint'

export const iconPath = 'iconos/navegacion'
export const buttonPath = 'navegacion/boton'

export interface VariantSet {
  id: string
  path: string
  library: string
  local: boolean
  metadata: Variants
  members: LibraryVariantComponent[]
}

interface Template extends VariantSet {
  families: LibraryVariantComponent[][]
}

interface Seed {
  component: LibraryVariantComponent
  page: Page
}

interface CreatedVariant extends Seed {
  metadata: Variants
}

interface IconSeed extends Seed {
  style: IconStyle
  color: IconColor
}

interface ButtonSeed extends Seed {
  slotComponentId: string | undefined
  style: IconStyle
  color: IconColor
  labelCount: number
}

interface Plan {
  page: Page
  fileId: string
  name: string
  iconSet: VariantSet
  template: Template
  icons: IconSeed[]
  buttons: ButtonSeed[]
  tokens: Map<IconColor, TokenColor>
}

function children(shape: Shape): Shape[] {
  return 'children' in shape ? shape.children : []
}

function props(component: LibraryVariantComponent): Map<string, string> {
  return new Map(Object.entries(component.variantProps).map(([name, value]) => [key(name), value ?? '']))
}

function same(value: string | undefined, expected: string): boolean {
  return key(value ?? '') === key(expected)
}

function activeColors(): Map<string, TokenColor> {
  const tokens = new Map<string, TokenColor>()
  for (const set of penpot.library.local.tokens?.sets ?? []) {
    if (!set.active) continue
    for (const token of set.tokens) {
      tokens.delete(token.name)
      if (token.type === 'color' && token.resolvedValueString) tokens.set(token.name, token)
    }
  }
  return tokens
}

export function uniqueVariantMembers(metadata: Variants): LibraryVariantComponent[] {
  const members = new Map<string, LibraryVariantComponent>()
  for (const member of metadata.variantComponents()) {
    if (member.isVariant() && !members.has(member.id)) members.set(member.id, member)
  }
  return [...members.values()]
}

function variantSets(): VariantSet[] {
  const local = penpot.library.local
  const seenLibraries = new Set<string>()
  const sets = new Map<string, VariantSet>()
  for (const library of [local, ...penpot.library.connected]) {
    if (seenLibraries.has(library.id)) continue
    seenLibraries.add(library.id)
    for (const component of library.components) {
      if (!component.isVariant()) continue
      const metadata = component.variants
      if (!metadata) continue
      const id = `${library.id}:${metadata.id}`
      if (sets.has(id)) continue
      const path = [component.path, component.name].filter(Boolean).join(' / ')
      sets.set(id, { id, path, library: library.name, local: library.id === local.id, metadata, members: uniqueVariantMembers(metadata) })
    }
  }
  return [...sets.values()]
}

export function hasProperties(set: VariantSet, required: string[]): boolean {
  const names = set.metadata.properties.map(key)
  return names.length === required.length && required.every(name => names.includes(name))
}

export function buttonTemplates(sets: VariantSet[]): Template[] {
  const templates: Template[] = []
  for (const set of sets) {
    if (!hasProperties(set, ['icono', 'estado', 'formato'])) continue
    const byIcon = new Map<string, Map<string, LibraryVariantComponent[]>>()
    for (const member of set.members) {
      const values = props(member)
      const icon = key(values.get('icono') ?? '')
      if (!icon) continue
      const combination = `${key(values.get('formato') ?? '')}:${key(values.get('estado') ?? '')}`
      const family = byIcon.get(icon) ?? new Map()
      family.set(combination, [...(family.get(combination) ?? []), member])
      byIcon.set(icon, family)
    }
    const families = [...byIcon.values()].flatMap(family => {
      const sources = buttonVariants.map(({ format, state }) => family.get(buttonKey(format, state)))
      return sources.every(source => source?.length === 1) ? [sources.map(source => source![0])] : []
    })
    if (families.length) templates.push({ ...set, families })
  }
  return templates.sort((a, b) => a.path.localeCompare(b.path, 'es'))
}

export function readCatalog(): Catalog {
  const file = penpot.currentFile
  const page = penpot.currentPage
  if (!file || !page) throw new Error('Abre un archivo de diseño de Penpot.')
  const sets = variantSets()
  const templates = buttonTemplates(sets)
  const icons = sets.filter(set => pathKey(set.path) === iconPath).sort((a, b) => Number(b.local) - Number(a.local))[0]
  const tokens = activeColors()
  const preferred = templates.find(template => template.local && pathKey(template.path) === buttonPath)
    ?? (templates.length === 1 ? templates[0] : undefined)
  return {
    file: file.name,
    page: page.name,
    tokens: [...tokens.keys()].sort((a, b) => a.localeCompare(b, 'es')),
    tokenColors: Object.fromEntries([...tokens].map(([name, token]) => [name, token.resolvedValueString ?? ''])),
    templates: templates.map(template => ({
      id: template.id,
      label: `${template.library} · ${template.path}${template.local ? '' : ' (biblioteca conectada)'}`,
      samples: templateSamples(template, icons),
    })),
    preferredTemplateId: preferred?.id ?? '',
  }
}

export function instanceHeads(shape: Shape): Shape[] {
  return children(shape).flatMap(child => child.isComponentHead() && child.isComponentCopyInstance() ? [child] : instanceHeads(child))
}

export function pickSlot(shape: Shape, iconSet: VariantSet, icon: string): Shape | undefined {
  const heads = instanceHeads(shape)
  const linked = heads.filter(head => {
    const component = head.component()
    return component?.isVariant() && component.variants?.id === iconSet.metadata.id
  })
  const matching = linked.filter(head => {
    const component = head.component()
    return component?.isVariant() && same(props(component).get('icono'), icon)
  })
  if (matching.length) return matching.length === 1 ? matching[0] : undefined
  if (linked.length) return linked.length === 1 ? linked[0] : undefined
  const named = heads.filter(head => {
    const component = head.component()
    return component && (same(component.name, icon) || same(head.name, 'Icono'))
  })
  if (named.length) return named.length === 1 ? named[0] : undefined
  const sized = heads.filter(head => Math.abs(head.width - iconSize) < 0.01 && Math.abs(head.height - iconSize) < 0.01)
  return sized.length === 1 ? sized[0] : undefined
}

export function labelsIn(shape: Shape, slotId: string | undefined, sourceName: string): Text[] {
  function collect(child: Shape): Text[] {
    if (child.id === slotId) return []
    return child.type === 'text' ? [child] : children(child).flatMap(collect)
  }
  const texts = children(shape).flatMap(collect)
  const matching = texts.filter(text => same(text.characters, sourceName) || /^(label|texto|etiqueta|nombre)( |$)/.test(key(text.name)))
  return matching.length ? matching : texts.length === 1 ? texts : []
}

function visibleIn(shape: Shape, board: Board): boolean {
  if (shape.hidden || shape.visible === false || shape.opacity === 0) return false
  const parent = shape.parent
  return !parent || parent.id === board.id || visibleIn(parent, board)
}

function fillColor(fills: Fill[] | 'mixed'): string | undefined {
  if (!Array.isArray(fills)) return undefined
  const fill = fills.find(fill => (fill.fillColor || fill.fillColorGradient) && fill.fillOpacity !== 0)
  if (!fill) return undefined
  function alpha(hex: string, opacity = 1): string {
    if (!/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(hex)) return 'transparent'
    const full = hex.length === 4 ? '#' + [...hex.slice(1)].map(digit => digit + digit).join('') : hex
    const original = full.length === 9 ? parseInt(full.slice(7), 16) / 255 : 1
    return opacity >= 1 ? full : `${full.slice(0, 7)}${Math.round(Math.max(0, opacity) * original * 255).toString(16).padStart(2, '0')}`
  }
  const gradient = fill.fillColorGradient
  if (!gradient?.stops.length) return fill.fillColor && alpha(fill.fillColor, fill.fillOpacity)
  const stops = gradient.stops.map(stop => `${alpha(stop.color, (stop.opacity ?? 1) * (fill.fillOpacity ?? 1))} ${stop.offset * 100}%`).join(', ')
  const angle = Math.atan2(gradient.endX - gradient.startX, gradient.startY - gradient.endY) * 180 / Math.PI
  return gradient.type === 'linear' ? `linear-gradient(${angle}deg, ${stops})` : `radial-gradient(ellipse at ${gradient.startX * 100}% ${gradient.startY * 100}%, ${stops})`
}

function iconAppearance(slot: Shape | undefined, index: number): { style: IconStyle; color: IconColor } {
  const source = slot?.component()
  const values = source?.isVariant() ? props(source) : undefined
  return {
    style: styles.find(value => same(values?.get('estilo'), value)) ?? 'Sólido',
    color: colors.find(value => same(values?.get('color'), value)) ?? buttonDefaults[buttonVariants[index].state].icon,
  }
}

export function templateFamily(template: Template, iconSet: VariantSet | undefined) {
  const families = template.families.map(family => family.map((component, index) => {
    const shape = component.mainInstance()
    if (shape?.type !== 'board') return undefined
    const sourceName = props(component).get('icono') ?? ''
    const slot = iconSet ? pickSlot(shape, iconSet, sourceName) : undefined
    return { component, shape, slot, labels: labelsIn(shape, slot?.id, sourceName), ...iconAppearance(slot, index) }
  }))
  return families.find(family => family.every(seed => seed?.slot && seed.labels.length))
    ?? families.find(family => family.every(seed => seed?.slot)) ?? families[0]
}

function templateSamples(template: Template, iconSet?: VariantSet): Partial<Record<string, ButtonSample>> {
  const samples: Partial<Record<string, ButtonSample>> = {}
  templateFamily(template, iconSet).forEach((seed, index) => {
    if (!seed) return
    const { shape, labels } = seed
    const { format, state } = buttonVariants[index]
    function surfaces(parent: Shape): Shape[] {
      return children(parent).flatMap(child => child.type === 'group' && !child.isComponentHead() ? surfaces(child) : [child])
    }
    const backgroundLayer = surfaces(shape).find(child =>
      'fills' in child && child.type !== 'text' && !child.isComponentHead() && visibleIn(child, shape)
      && Math.abs(child.x - shape.x) < 0.5 && Math.abs(child.y - shape.y) < 0.5
      && Math.abs(child.width - shape.width) < 0.5 && Math.abs(child.height - shape.height) < 0.5 && fillColor(child.fills),
    )
    const surface = backgroundLayer && 'fills' in backgroundLayer ? backgroundLayer : shape
    const label = labels.find(text => visibleIn(text, shape))
    samples[buttonKey(format, state)] = {
      background: fillColor(surface.fills) ?? 'transparent', radius: surface.borderRadius || 0,
      style: seed.style, color: seed.color,
      label: label ? {
        color: fillColor(label.fills) ?? 'inherit', family: label.fontFamily, weight: label.fontWeight, align: label.align ?? 'center',
      } : null,
    }
  })
  return samples
}

export function hasMixedTextStyle(label: Text): boolean {
  return [
    label.fontId, label.fontFamily, label.fontVariantId, label.fontSize, label.fontWeight, label.fontStyle,
    label.lineHeight, label.letterSpacing, label.textTransform, label.textDecoration, label.direction, label.align, label.fills,
  ].includes('mixed')
}

export function preflight(draft: Draft): Plan {
  const page = penpot.currentPage
  const file = penpot.currentFile
  if (!page || !file) throw new Error('Abre un archivo de diseño de Penpot.')
  const name = validateName(draft.name)
  if (!styles.every(style => typeof draft.svgs[style] === 'string' && draft.svgs[style].startsWith('<svg ') && draft.svgs[style].length <= maxSvgBytes * 2)) {
    throw new Error('Carga dos SVG válidos antes de continuar.')
  }
  const sets = variantSets()
  const template = buttonTemplates(sets).find(candidate => candidate.id === draft.templateId)
  if (!template) throw new Error('Selecciona un conjunto con Icono, Estado y Formato y nueve combinaciones para un mismo icono.')
  if (!template.local) throw new Error(`Abre «${template.library}» para ampliar el conjunto «${template.path}».`)
  const targets = sets.filter(set => pathKey(set.path) === iconPath && hasProperties(set, ['icono', 'estilo', 'color']))
  const localTargets = targets.filter(set => set.local)
  if (localTargets.length > 1) throw new Error('Hay más de un conjunto local «Iconos / Navegación». Identifica un único destino.')
  const [iconSet] = localTargets
  if (!iconSet) {
    if (targets.length) throw new Error(`Abre «${targets[0].library}» para ampliar «Iconos / Navegación». Ambos conjuntos deben estar en el mismo archivo.`)
    throw new Error('El archivo necesita el conjunto «Iconos / Navegación» con las propiedades Icono, Estilo y Color.')
  }
  for (const set of [iconSet, template]) {
    if (set.members.some(member => same(props(member).get('icono'), name))) {
      throw new Error(`Ya existe «${name}» en «${set.path}». Elige otro nombre.`)
    }
  }
  const pages = file.pages
  const originId = page.id
  function pageFor(set: VariantSet): Page {
    const target = pages.find(candidate => candidate.getShapeById(set.metadata.id)?.type === 'board')
    if (!target) throw new Error(`No se pudo localizar la página de «${set.path}».`)
    if (target.id !== originId && typeof penpot.openPage !== 'function') {
      throw new Error('Esta versión de Penpot necesita que ambos conjuntos estén en la página abierta.')
    }
    return target
  }
  const iconPage = pageFor(iconSet)
  const buttonPage = pageFor(template)
  const iconSources = iconSet.members.filter(member => member.mainInstance()?.type === 'board')
  if (!iconSources.length) throw new Error('El conjunto de iconos necesita una variante principal editable.')
  const icons = iconVariants.map(({ style, color }) => ({
    style, color, page: iconPage,
    component: iconSources.find(member => {
      const values = props(member)
      return same(values.get('estilo'), style) && same(values.get('color'), color)
    }) ?? iconSources[0],
  }))
  const family = templateFamily(template, iconSet)
  if (!family.every(seed => seed?.slot)) throw new Error(`En «${template.path}» no se pudo identificar una instancia de icono única en cada Estado y Formato de una misma familia.`)
  const buttons = family.map((seed, index): ButtonSeed => {
    const { component, labels, slot, style, color } = seed!
    if (!labels.length) {
      const { format, state } = buttonVariants[index]
      throw new Error(`No se pudo identificar la etiqueta de ${format} / ${state} en la plantilla.`)
    }
    // Penpot conserva el estilo del primer tramo al cambiar characters. Evita aplanar etiquetas con estilos mixtos.
    if (labels.some(hasMixedTextStyle)) {
      throw new Error('Una etiqueta de la plantilla tiene estilos mixtos. Usa una etiqueta con estilo uniforme para conservar su formato.')
    }
    return { component, page: buttonPage, slotComponentId: slot?.component()?.id, style, color, labelCount: labels.length }
  })
  const tokens = new Map<IconColor, TokenColor>()
  const available = activeColors()
  for (const color of colors) {
    const choice = draft.tokens[color]
    if (!choice) continue
    const token = available.get(choice)
    if (!token) throw new Error(`El token «${choice}» ya no está activo. Actualiza los recursos.`)
    tokens.set(color, token)
  }
  return { page, fileId: file.id, name, iconSet, template, icons, buttons, tokens }
}

async function activate(fileId: string, page: Page) {
  if (penpot.currentFile?.id !== fileId) throw new Error('El archivo de Penpot cambió durante la generación.')
  if (penpot.currentPage?.id !== page.id) await penpot.openPage(page)
  assertPage(fileId, page)
}

function assertPage(fileId: string, page: Page) {
  if (penpot.currentFile?.id !== fileId || penpot.currentPage?.id !== page.id) {
    throw new Error('El archivo o la página de Penpot cambió durante la generación.')
  }
}

async function waitFor<T>(fileId: string, page: Page, read: () => T | undefined, failure: string): Promise<T> {
  const deadline = Date.now() + 2600
  do {
    assertPage(fileId, page)
    const result = read()
    if (result !== undefined) return result
    await new Promise(resolve => setTimeout(resolve, 24))
  } while (Date.now() < deadline)
  throw new Error(failure)
}

function applyIconToken(shape: Shape, token: TokenColor) {
  if (shape.type !== 'group') {
    if ('fills' in shape && Array.isArray(shape.fills) && shape.fills.some(fill => fill.fillColor && fill.fillOpacity !== 0)) {
      shape.applyToken(token, ['fill'])
    }
    if ('strokes' in shape && shape.strokes.some(stroke => stroke.strokeColor && stroke.strokeOpacity !== 0)) {
      shape.applyToken(token, ['strokeColor'])
    }
  }
  for (const child of children(shape)) applyIconToken(child, token)
}

async function duplicateVariant(
  plan: Plan, seed: Seed, set: VariantSet, desired: Record<string, string>, created: CreatedVariant[],
): Promise<{ component: LibraryVariantComponent; board: Board }> {
  const { component, page } = seed
  await activate(plan.fileId, page)
  const metadata = set.metadata
  const members = uniqueVariantMembers(metadata)
  if (members.some(member => {
    const values = props(member)
    return Object.entries(desired).every(([name, value]) => same(values.get(name), value))
  })) throw new Error(`La combinación ya existe en «${set.path}». Vuelve a validar el lote.`)
  const existing = new Set(members.map(member => member.id))
  const sourceProps = Object.entries(component.variantProps)
  const [last] = sourceProps.at(-1) ?? []
  function identifyCopy(): LibraryVariantComponent | undefined {
    const selected = new Set(penpot.selection.map(shape => shape.id))
    const added = uniqueVariantMembers(metadata).filter(member => !existing.has(member.id))
    const matching = added.filter(member => last && /^Value \d+$/.test(member.variantProps[last]) && member.variantProps[last] !== component.variantProps[last]
      && sourceProps.slice(0, -1).every(([name, value]) => member.variantProps[name] === value))
    const confirmed = matching.filter(member => selected.has(member.mainInstance()?.id))
    return confirmed.length === 1 ? confirmed[0] : added.length === 1 && matching.length === 1 ? matching[0] : undefined
  }
  let copy: LibraryVariantComponent
  try {
    component.addVariant()
    copy = await waitFor(plan.fileId, page, identifyCopy,
      `Penpot no confirmó la nueva variante en «${set.path}». Revisa el conjunto si aparecieron copias simultáneas.`)
  } catch (error) {
    const partial = identifyCopy()
    if (partial) created.push({ component: partial, page, metadata })
    throw error
  }
  created.push({ component: copy, page, metadata })
  const board = copy.mainInstance()
  if (board?.type !== 'board') throw new Error('Penpot no devolvió el marco de la variante nueva.')

  // Penpot 2.18 devuelve Variants.properties sin orden. variantProps mantiene el orden de las propiedades del componente.
  const keys = Object.keys(copy.variantProps)
  for (const [position, label] of keys.entries()) {
    const value = desired[key(label)]
    if (value !== undefined && copy.variantProps[label] !== value) copy.setVariantProperty(position, value)
  }
  await waitFor(plan.fileId, page, () => {
    const values = props(copy)
    if (Object.entries(desired).every(([name, value]) => values.get(name) === value)) return true
  }, `Penpot no guardó las propiedades de la nueva variante en «${set.path}».`)
  return { component: copy, board }
}

export async function generate(draft: Draft, plan: Plan): Promise<void> {
  const { fileId, name, iconSet, template, tokens } = plan
  const created: CreatedVariant[] = []
  const imported: { page: Page; id: string }[] = []
  const newIcons = new Map<string, LibraryVariantComponent>()
  const selection = penpot.selection.map(shape => shape.id)
  const containers = [
    { set: iconSet, page: plan.icons[0].page }, { set: template, page: plan.buttons[0].page },
  ].flatMap(({ set, page }) => {
    const board = page.getShapeById(set.metadata.id)
    if (board?.type !== 'board' || board.flex || board.grid) return []
    return [{ set, page, board, width: board.width, height: board.height, members: new Set(set.members.map(member => member.id)) }]
  })
  const undo = penpot.history.undoBlockBegin()
  try {
    for (const seed of plan.icons) {
      const { style, color, page } = seed
      const values = props(seed.component)
      const { component, board } = await duplicateVariant(plan, seed, iconSet, {
        icono: name,
        estilo: same(values.get('estilo'), style) ? values.get('estilo')! : style,
        color: same(values.get('color'), color) ? values.get('color')! : color,
      }, created)
      const originalChildren = [...board.children]
      const svg = penpot.createShapeFromSvg(colorize(draft.svgs[style], palette[color]))
      if (!svg?.id) throw new Error(`Penpot no pudo importar el SVG ${style.toLowerCase()}.`)
      imported.push({ page, id: svg.id })
      const group = await waitFor<Group>(fileId, page, () => {
        const ready = page.getShapeById(svg.id)
        if (ready?.type === 'group' && ready.children.length) return ready
      }, `Penpot no pudo interpretar el SVG ${style.toLowerCase()}.`)
      for (const shape of originalChildren) shape.remove()
      if (board.flex || board.grid) {
        board.horizontalSizing = 'fix'
        board.verticalSizing = 'fix'
      }
      board.resize(iconSize, iconSize)
      group.name = 'Vector'
      board.appendChild(group)
      await waitFor(fileId, page, () => {
        if (group.parent?.id === board.id && Math.abs(board.width - iconSize) < 0.01 && Math.abs(board.height - iconSize) < 0.01) return true
      }, 'Penpot no pudo encajar el SVG en el marco de 24 × 24 px.')
      const layout = group.layoutChild
      if (layout) layout.absolute = true
      group.parentX = 0
      group.parentY = 0
      const token = tokens.get(color)
      if (token) applyIconToken(group, token)
      newIcons.set(`${style}:${color}`, component)
    }
    for (const [index, seed] of plan.buttons.entries()) {
      const { state, format } = buttonVariants[index]
      const values = props(seed.component)
      const { board } = await duplicateVariant(plan, seed, template, {
        icono: name, estado: values.get('estado') ?? state, formato: values.get('formato') ?? format,
      }, created)
      const slot = pickSlot(board, iconSet, values.get('icono') ?? '')
      const icon = newIcons.get(`${seed.style}:${seed.color}`)
      if (!slot || !icon || (seed.slotComponentId && slot.component()?.id !== seed.slotComponentId)) {
        throw new Error(`Penpot no pudo localizar el icono de ${format} / ${state} en la variante duplicada.`)
      }
      const source = seed.component.mainInstance()
      const labels = labelsIn(board, slot.id, values.get('icono') ?? '')
      if (labels.length !== seed.labelCount) throw new Error(`Penpot no pudo identificar las etiquetas de ${format} / ${state}.`)
      for (const label of labels) label.characters = name
      slot.swapComponent(icon)
      const instance = await waitFor(fileId, seed.page, () => instanceHeads(board).find(head => head.component()?.id === icon.id),
        `Penpot no pudo enlazar el nuevo icono en ${format} / ${state}.`)
      if (Math.abs(instance.width - iconSize) >= 0.01 || Math.abs(instance.height - iconSize) >= 0.01) instance.resize(iconSize, iconSize)
      if (typeof penpot.waitForLayoutUpdate === 'function') await penpot.waitForLayoutUpdate(6000)
      if (Math.abs(board.width - source.width) >= 0.01 || Math.abs(board.height - source.height) >= 0.01) {
        if (board.flex || board.grid) {
          board.horizontalSizing = 'fix'
          board.verticalSizing = 'fix'
        }
        board.resize(source.width, source.height)
        if (typeof penpot.waitForLayoutUpdate === 'function') await penpot.waitForLayoutUpdate(6000)
      }
      await waitFor(fileId, seed.page, () => {
        if (labels.every(label => label.characters === name) && Math.abs(board.width - source.width) < 0.01
          && Math.abs(board.height - source.height) < 0.01 && Math.abs(instance.width - iconSize) < 0.01
          && Math.abs(instance.height - iconSize) < 0.01) return true
      }, `Penpot no conservó las dimensiones o las etiquetas de ${format} / ${state}.`)

    }
  } catch (error) {
    try {
      for (const { component, page, metadata } of created.reverse()) {
        await activate(fileId, page)
        if (uniqueVariantMembers(metadata).some(member => member.id === component.id)) component.remove()
        await waitFor(fileId, page, () => uniqueVariantMembers(metadata).every(member => member.id !== component.id) ? true : undefined,
          'Penpot no confirmó la limpieza de una variante nueva.')
      }
      for (const { id, page } of imported.reverse()) {
        await activate(fileId, page)
        page.getShapeById(id)?.remove()
      }
      for (const { set, page, board, width, height, members } of containers) {
        const current = uniqueVariantMembers(set.metadata)
        if (current.length === members.size && current.every(member => members.has(member.id))
          && (board.width !== width || board.height !== height)) {
          await activate(fileId, page)
          board.resize(width, height)
        }
      }
    } catch {
      const message = error instanceof Error ? error.message : 'Penpot interrumpió la generación.'
      throw new Error(`${message} Usa Deshacer si quedaron variantes del lote.`)
    }
    throw error
  } finally {
    penpot.history.undoBlockFinish(undo)
    if (penpot.currentFile?.id === fileId) {
      await activate(fileId, plan.page)
      penpot.selection = selection.flatMap(id => {
        const shape = plan.page.getShapeById(id)
        return shape ? [shape] : []
      })
    }
  }
}
