import type { Board, Group, LibraryComponent, LibraryVariantComponent, Page, Shape, TokenColor, VariantContainer } from '@penpot/plugin-types'
import {
  buttonDefaults, buttonKey, buttonSizes, buttonVariants, familyPath, formats, iconSize, iconVariants, states,
  key, maxSvgBytes, palette, pathKey, styles, tokenRoles, validateName,
  type ButtonFormat, type ButtonState, type Catalog, type Draft, type IconColor, type TokenRole,
} from './model'
import { colorize } from './paint'

interface Template {
  id: string
  label: string
  variants: Map<string, LibraryVariantComponent>
}

interface Plan {
  page: Page
  fileId: string
  name: string
  tokens: Map<TokenRole, TokenColor>
  template?: Template
}

function children(shape: Shape): Shape[] {
  return 'children' in shape ? shape.children : []
}

function descendants(shape: Shape): Shape[] {
  return children(shape).flatMap(child => [child, ...descendants(child)])
}

function componentPath(component: LibraryComponent): string {
  return [component.path, component.name].filter(Boolean).join(' / ')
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

function libraries() {
  return [penpot.library.local, ...penpot.library.connected]
}

function buttonTemplates(): Template[] {
  const templates: Template[] = []
  for (const library of libraries()) {
    const groups = new Map<string, Template>()
    for (const component of library.components) {
      if (!component.isVariant() || !component.variants) continue
      const props = new Map(Object.entries(component.variantProps).map(([name, value]) => [key(name), key(value)]))
      const format = props.get('formato')
      const state = props.get('estado')
      if (!format || !state) continue
      const id = `${library.id}:${component.variants.id}`
      const variantKey = `${format}:${state}`
      const label = `${library.name} · ${componentPath(component)}`
      const group = groups.get(id) ?? { id, label, variants: new Map() }
      if (group.variants.has(variantKey)) {
        group.variants.delete(variantKey)
        group.label = ''
      } else {
        group.variants.set(variantKey, component)
      }
      groups.set(id, group)
    }
    for (const template of groups.values()) {
      if (template.label && buttonVariants.every(({ format, state }) => template.variants.has(buttonKey(format, state)))) {
        templates.push(template)
      }
    }
  }
  return templates.sort((a, b) => a.label.localeCompare(b.label, 'es'))
}

export function readCatalog(): Catalog {
  const file = penpot.currentFile
  const page = penpot.currentPage
  if (!file || !page) throw new Error('Abre un archivo de diseño de Penpot.')
  return {
    file: file.name,
    page: page.name,
    tokens: [...activeColors().keys()].sort((a, b) => a.localeCompare(b, 'es')),
    templates: buttonTemplates().map(({ id, label }) => ({ id, label })),
  }
}

function slots(shape: Shape): Shape[] {
  return descendants(shape).filter(child => child.isComponentCopyInstance() && child.isComponentHead() && key(child.name) === 'icono')
}

export function preflight(draft: Draft): Plan {
  const page = penpot.currentPage
  const file = penpot.currentFile
  if (!page || !file) throw new Error('Abre un archivo de diseño de Penpot.')
  if (typeof penpot.createVariantFromComponents !== 'function') {
    throw new Error('Esta versión de Penpot no ofrece la API para crear conjuntos de variantes.')
  }
  const name = validateName(draft.name)
  if (!styles.every(style => typeof draft.svgs[style] === 'string' && draft.svgs[style].startsWith('<svg ') && draft.svgs[style].length <= maxSvgBytes * 2)) {
    throw new Error('Carga dos SVG válidos antes de continuar.')
  }
  const targets = (['Iconos', 'Botones'] as const).map(family => pathKey(familyPath(family, name)))
  for (const library of libraries()) {
    if (library.components.some(component => {
      const path = pathKey(componentPath(component))
      return targets.some(target => path === target || path.startsWith(`${target}/`))
    })) {
      throw new Error(`Ya existen componentes o variantes para «${name}» en «${library.name}». Elige otro nombre.`)
    }
  }
  for (const shape of page.findShapes({ type: 'board' })) {
    if ((shape as Board).isVariantContainer() && targets.includes(pathKey(shape.name))) {
      throw new Error(`Ya existe un conjunto de variantes para «${name}» en esta página.`)
    }
  }

  let template: Template | undefined
  if (draft.templateId) {
    template = buttonTemplates().find(candidate => candidate.id === draft.templateId)
    if (!template) throw new Error('La plantilla de botones ya no está disponible. Actualiza los recursos.')
    for (const { format, state } of buttonVariants) {
      const main = template.variants.get(buttonKey(format, state))?.mainInstance()
      const iconSlots = main ? slots(main) : []
      if (main?.type !== 'board' || iconSlots.length !== 1 || !isIconSize(iconSlots[0])) {
        throw new Error(`La plantilla necesita una única instancia «Icono» de 24 × 24 px en ${format} / ${state}.`)
      }
    }
  }
  const available = activeColors()
  const tokens = new Map<TokenRole, TokenColor>()
  for (const role of tokenRoles) {
    const choice = draft.tokens[role]
    if (!choice || (template && role in buttonDefaults)) continue
    const token = available.get(choice)
    if (!token) throw new Error(`El token «${choice}» ya no está activo. Actualiza los recursos.`)
    tokens.set(role, token)
  }
  return { page, fileId: file.id, name, tokens, template }
}

function isIconSize(shape: Shape): boolean {
  return Math.abs(shape.width - iconSize) < 0.01 && Math.abs(shape.height - iconSize) < 0.01
}

function assertPage({ page, fileId }: Plan) {
  if (penpot.currentFile?.id !== fileId || penpot.currentPage?.id !== page.id) {
    throw new Error('La página de Penpot cambió durante la generación.')
  }
}

async function waitFor<T>(plan: Plan, read: () => T | undefined, failure: string): Promise<T> {
  const deadline = Date.now() + 2600
  do {
    assertPage(plan)
    const result = read()
    if (result !== undefined) return result
    await new Promise(resolve => setTimeout(resolve, 24))
  } while (Date.now() < deadline)
  throw new Error(failure)
}

function newBoard(width: number, height: number, x: number, y: number, tracked: Shape[]): Board {
  const board = penpot.createBoard()
  if (!board?.id) throw new Error('Penpot no pudo crear un marco en esta página.')
  tracked.push(board)
  board.resize(width, height)
  board.fills = []
  board.x = x
  board.y = y
  return board
}

function applyIconToken(group: Group, token?: TokenColor) {
  if (!token) return
  for (const shape of descendants(group)) {
    if (shape.type === 'group') continue
    if ('fills' in shape && Array.isArray(shape.fills) && shape.fills.some(fill => fill.fillColor && fill.fillOpacity !== 0)) {
      shape.applyToken(token, ['fill'])
    }
    if ('strokes' in shape && shape.strokes.some(stroke => stroke.strokeColor && stroke.strokeOpacity !== 0)) {
      shape.applyToken(token, ['strokeColor'])
    }
  }
}

function place(board: Board, shape: Shape, x: number, y: number) {
  board.appendChild(shape)
  shape.parentX = x
  shape.parentY = y
}

interface VariantItem {
  board: Board
  values: [string, string]
}

async function createSet(
  plan: Plan, path: string, names: [string, string], items: VariantItem[],
  components: LibraryComponent[], shapes: Shape[],
): Promise<{ container: VariantContainer; components: LibraryVariantComponent[] }> {
  const members = items.map(({ board }, index) => {
    board.name = `${path} / ${index + 1}`
    const member = penpot.library.local.createComponent([board])
    if (!member?.id) throw new Error('Penpot no pudo registrar un componente en la biblioteca.')
    components.push(member)
    return member
  })
  const mains = members.map(component => component.mainInstance())
  if (mains.some(main => main?.type !== 'board')) throw new Error('Penpot no creó los componentes sobre los marcos esperados.')
  const container = penpot.createVariantFromComponents(mains as Board[])
  if (!container?.id) throw new Error('Penpot no pudo combinar los componentes en variantes.')
  shapes.push(container)
  const variants = await waitFor(plan, () => {
    const settled = plan.page.getShapeById(container.id) as VariantContainer | null
    const metadata = settled?.variants
    if (metadata?.variantComponents().length === items.length && members.every(member => member.isVariant())) return metadata
  }, 'Penpot no terminó de combinar las variantes.')
  if (variants.properties.length === 1) variants.addProperty()
  await waitFor(plan, () => variants.properties.length === 2 ? true : undefined, 'Penpot no pudo asignar dos propiedades al conjunto.')
  names.forEach((name, position) => variants.renameProperty(position, name))
  await waitFor(plan, () => names.every((name, index) => variants.properties[index] === name) ? true : undefined, 'Penpot no pudo nombrar las propiedades.')
  const variantMembers = members as LibraryVariantComponent[]
  variantMembers.forEach((member, index) => member.setVariantProperty(1, items[index].values[1]))
  variantMembers.forEach((member, index) => member.setVariantProperty(0, items[index].values[0]))
  await waitFor(plan, () => variantMembers.every((member, index) =>
    names.every((name, position) => member.variantProps[name] === items[index].values[position]),
  ) ? true : undefined, 'Penpot no confirmó todas las combinaciones de variantes.')
  container.name = path
  return { container, components: variantMembers }
}

function fallbackButton(board: Board, format: ButtonFormat, state: ButtonState, icon: Shape, tracked: Shape[], token?: TokenColor) {
  const design = buttonDefaults[state]
  board.borderRadius = 8
  board.fills = [{ fillColor: design.background, fillOpacity: 1 }]
  if (token) board.applyToken(token, ['fill'])
  const mobile = format === 'Móvil'
  place(board, icon, mobile ? (board.width - iconSize) / 2 : 12, (board.height - iconSize) / 2)
  if (!mobile) {
    const text = penpot.createText('Acción')
    if (!text?.id) throw new Error('Penpot no pudo crear la etiqueta del botón.')
    tracked.push(text)
    text.name = 'Etiqueta'
    text.fontSize = '14'
    text.fills = [{ fillColor: design.text, fillOpacity: 1 }]
    text.growType = 'fixed'
    text.verticalAlign = 'center'
    text.resize(board.width - 56, board.height)
    place(board, text, 44, 0)
  }
}

async function templateButton(plan: Plan, board: Board, template: LibraryComponent, icon: LibraryComponent, tracked: Shape[]) {
  const instance = template.instance()
  if (!instance?.id) throw new Error('No se pudo crear la instancia de la plantilla.')
  tracked.push(instance)
  place(board, instance, 0, 0)
  slots(instance)[0]?.swapComponent(icon)
  await waitFor(plan, () => descendants(instance).some(shape => shape.isComponentCopyInstance() && shape.component()?.id === icon.id) ? true : undefined,
    'Penpot no pudo reemplazar el icono de la plantilla.')
}

export async function generate(draft: Draft, plan: Plan): Promise<void> {
  const { page, name, tokens, template } = plan
  const shapes: Shape[] = []
  const components: LibraryComponent[] = []
  const position = penpot.viewport.center
  const existing = children(page.root)
  const x = Math.round(existing.reduce((edge, shape) => Math.max(edge, shape.x + shape.width), position.x - 340) + 64)
  const y = Math.round(position.y - 152)
  const undo = penpot.history.undoBlockBegin()
  try {
    const iconItems: VariantItem[] = []
    for (const [index, { style, color }] of iconVariants.entries()) {
      assertPage(plan)
      const board = newBoard(iconSize, iconSize, x + (index % 3) * 48, y + Math.floor(index / 3) * 48, shapes)
      const imported = penpot.createShapeFromSvg(colorize(draft.svgs[style], palette[color]))
      if (!imported?.id) throw new Error(`Penpot no pudo importar el SVG ${style.toLowerCase()}.`)
      shapes.push(imported)
      const group = await waitFor(plan, () => {
        const ready = page.getShapeById(imported.id)
        if (ready?.type === 'group' && ready.children.length) return ready
      }, `Penpot no pudo interpretar el SVG ${style.toLowerCase()}.`)
      group.name = 'Vector'
      place(board, group, 0, 0)
      applyIconToken(group, tokens.get(color))
      iconItems.push({ board, values: [style, color] })
    }
    const icons = await createSet(plan, familyPath('Iconos', name), ['Estilo', 'Color'], iconItems, components, shapes)
    const solid = new Map<IconColor, LibraryComponent>()
    iconVariants.forEach(({ style, color }, index) => {
      if (style === 'Sólido') solid.set(color, icons.components[index])
    })

    const buttonItems: VariantItem[] = []
    let rowY = y + 170
    for (const format of formats) {
      let columnX = x
      let rowHeight = 0
      for (const state of states) {
        assertPage(plan)
        const source = template?.variants.get(buttonKey(format, state))
        const main = source?.mainInstance()
        const { width, height } = main ?? buttonSizes[format]
        const board = newBoard(width, height, columnX, rowY, shapes)
        const icon = solid.get(buttonDefaults[state].icon)!
        if (source) {
          await templateButton(plan, board, source, icon, shapes)
        } else {
          const instance = icon.instance()
          if (!instance?.id) throw new Error('No se pudo vincular el icono al botón.')
          shapes.push(instance)
          fallbackButton(board, format, state, instance, shapes, tokens.get(state))
        }
        buttonItems.push({ board, values: [state, format] })
        columnX += width + 24
        rowHeight = Math.max(rowHeight, height)
      }
      rowY += rowHeight + 24
    }
    const buttons = await createSet(plan, familyPath('Botones', name), ['Estado', 'Formato'], buttonItems, components, shapes)
    assertPage(plan)
    penpot.selection = [icons.container, buttons.container]
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Penpot interrumpió la generación.'
    try {
      assertPage(plan)
      for (const component of components.reverse()) component.remove()
      for (const shape of shapes.reverse()) page.getShapeById(shape.id)?.remove()
    } catch {
      throw new Error(`${message} Revisa el lienzo original y usa Deshacer si quedaron cambios.`)
    }
    throw new Error(message)
  } finally {
    penpot.history.undoBlockFinish(undo)
  }
}
