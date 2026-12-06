import type { Board, Group, LibraryVariantComponent, Page, Shape, TokenColor, Variants } from '@penpot/plugin-types'
import {
  buttonDefaults, buttonKey, buttonVariants, colors, iconSize, iconVariants, key, maxSvgBytes, palette, pathKey,
  styles, validateName, type Catalog, type Draft, type IconColor, type IconStyle,
} from './model'
import { colorize } from './paint'

const iconPath = 'iconos/navegacion'
const buttonPath = 'navegacion/boton'

interface VariantSet {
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

interface IconSeed extends Seed {
  style: IconStyle
  color: IconColor
}

interface ButtonSeed extends Seed {
  slotComponentId: string | undefined
  style: IconStyle
  color: IconColor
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

function variantSets(): VariantSet[] {
  const local = penpot.library.local
  const sets = new Map<string, VariantSet>()
  for (const library of [local, ...penpot.library.connected]) {
    for (const component of library.components) {
      if (!component.isVariant()) continue
      const metadata = component.variants
      if (!metadata) continue
      const id = `${library.id}:${metadata.id}`
      let set = sets.get(id)
      if (!set) {
        const path = [component.path, component.name].filter(Boolean).join(' / ')
        set = { id, path, library: library.name, local: library.id === local.id, metadata, members: [] }
        sets.set(id, set)
      }
      set.members.push(component)
    }
  }
  return [...sets.values()]
}

function hasProperties(set: VariantSet, required: string[]): boolean {
  const names = set.metadata.properties.map(key)
  return names.length === required.length && required.every(name => names.includes(name))
}

function buttonTemplates(sets: VariantSet[]): Template[] {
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
  const templates = buttonTemplates(variantSets())
  const preferred = templates.find(template => template.local && pathKey(template.path) === buttonPath)
    ?? (templates.length === 1 ? templates[0] : undefined)
  return {
    file: file.name,
    page: page.name,
    tokens: [...activeColors().keys()].sort((a, b) => a.localeCompare(b, 'es')),
    templates: templates.map(({ id, path, library, local }) => ({ id, label: `${library} · ${path}${local ? '' : ' (biblioteca conectada)'}` })),
    preferredTemplateId: preferred?.id ?? '',
  }
}

function instanceHeads(shape: Shape): Shape[] {
  return children(shape).flatMap(child => child.isComponentHead() && child.isComponentCopyInstance() ? [child] : instanceHeads(child))
}

function pickSlot(shape: Shape, iconSet: VariantSet, icon: string): Shape | undefined {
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
  const buttons = template.families.map(family => family.map((component, index): ButtonSeed | undefined => {
    const main = component.mainInstance()
    const slot = main?.type === 'board' ? pickSlot(main, iconSet, props(component).get('icono') ?? '') : undefined
    if (!slot) return undefined
    const source = slot.component()
    const values = source?.isVariant() ? props(source) : undefined
    const style = styles.find(value => same(values?.get('estilo'), value)) ?? 'Sólido'
    const color = colors.find(value => same(values?.get('color'), value)) ?? buttonDefaults[buttonVariants[index].state].icon
    return { component, page: buttonPage, slotComponentId: source?.id, style, color }
  })).find(family => family.every((seed): seed is ButtonSeed => seed !== undefined))
  if (!buttons) throw new Error(`En «${template.path}» no se pudo identificar una instancia de icono única en cada Estado y Formato de una misma familia.`)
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
  plan: Plan, seed: Seed, set: VariantSet, desired: Record<string, string>, created: Seed[],
): Promise<{ component: LibraryVariantComponent; board: Board }> {
  const { component, page } = seed
  await activate(plan.fileId, page)
  const metadata = set.metadata
  const members = metadata.variantComponents()
  if (members.some(member => {
    if (!member.isVariant()) return false
    const values = props(member)
    return Object.entries(desired).every(([name, value]) => same(values.get(name), value))
  })) throw new Error(`La combinación ya existe en «${set.path}». Vuelve a validar el lote.`)
  const existing = new Set(members.map(member => member.id))
  component.addVariant()
  const copy = await waitFor(plan.fileId, page, () => {
    const selected = new Set(penpot.selection.map(shape => shape.id))
    const added = metadata.variantComponents().filter((member): member is LibraryVariantComponent => !existing.has(member.id) && member.isVariant())
    const ours = added.filter(member => selected.has(member.mainInstance()?.id))
    if (ours.length === 1) return ours[0]
  }, `Penpot no confirmó la nueva variante en «${set.path}». Revisa el conjunto y usa Deshacer si quedó una copia.`)
  created.push({ component: copy, page })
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
  const created: Seed[] = []
  const imported: { page: Page; id: string }[] = []
  const newIcons = new Map<string, LibraryVariantComponent>()
  const selection = penpot.selection.map(shape => shape.id)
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
      slot.swapComponent(icon)
      await waitFor(fileId, seed.page, () => instanceHeads(board).some(head => head.component()?.id === icon.id) ? true : undefined,
        `Penpot no pudo enlazar el nuevo icono en ${format} / ${state}.`)
    }
  } catch (error) {
    try {
      for (const { component, page } of created.reverse()) {
        await activate(fileId, page)
        if (penpot.library.local.components.some(member => member.id === component.id)) component.remove()
        await waitFor(fileId, page, () => penpot.library.local.components.every(member => member.id !== component.id) ? true : undefined,
          'Penpot no confirmó la limpieza de una variante nueva.')
      }
      for (const { id, page } of imported.reverse()) {
        await activate(fileId, page)
        page.getShapeById(id)?.remove()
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
