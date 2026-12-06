import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const bundle = readFileSync(new URL('../dist/plugin.js', import.meta.url), 'utf8')
const svg = '<svg width="24" height="24"><path fill="currentColor" d="M0 0h12v12z"/></svg>'
const styles = ['Contorno', 'Sólido']
const colors = ['Negro', 'Blanco', 'Gris']
const states = ['Activo', 'Inactivo', 'Hover']
const formats = ['Móvil', 'Compacto', 'Extendido']
const iconMatrix = styles.flatMap(Estilo => colors.map(Color => ({ Estilo, Color })))
const buttonMatrix = formats.flatMap(Formato => states.map(Estado => ({ Estado, Formato })))

function editor({ failSvg = 0, failSwap = false, omitSelection = false, failAfterAdd = false, ambiguousSlots = false, connected = false } = {}) {
  let nextId = 0
  let imports = 0
  let handler
  let undoCount = 0
  const shapes = new Map()
  const replies = []
  const applied = []
  const visits = []
  const local = { id: 'local', name: 'Comic Shop', tokens: { sets: [] }, components: [] }
  const shared = { id: 'shared', name: 'Comic Shop compartida', components: [] }

  function page(id, name) {
    return {
      id, name, root: { children: [], pageId: id },
      getShapeById: shapeId => shapes.get(shapeId)?.pageId === id ? shapes.get(shapeId) : null,
    }
  }
  const start = page('start', 'Pruebas')
  const iconPage = page('icons', 'Iconos')
  const buttonPage = page('buttons', 'Navegación')

  function shape(type, parent = penpot.currentPage.root) {
    const item = {
      id: String(++nextId), pageId: parent.pageId, name: '', x: 0, y: 0, type, children: [], parent, width: 24, height: 24,
      fills: [], strokes: [], tokens: {},
      resize(width, height) { this.width = width; this.height = height },
      appendChild(child) {
        assert.equal(penpot.currentPage.id, this.pageId)
        child.parent.children = child.parent.children.filter(member => member !== child)
        this.children.push(child)
        child.parent = this
      },
      isComponentCopyInstance() { return !!this.source },
      isComponentHead() { return !!this.source },
      component() { return this.source },
      applyToken(token, properties) { applied.push({ id: this.id, token: token.name, properties }) },
      swapComponent(target) {
        assert.equal(penpot.currentPage.id, this.pageId)
        if (failSwap) throw new Error('Penpot rechazó la sustitución del icono.')
        this.source = target
      },
      remove() {
        assert.equal(penpot.currentPage.id, this.pageId)
        for (const child of [...this.children]) child.remove()
        this.parent.children = this.parent.children.filter(member => member !== this)
        shapes.delete(this.id)
      },
    }
    parent.children.push(item)
    shapes.set(item.id, item)
    return item
  }

  function clone(original, parent) {
    const copy = shape(original.type, parent)
    for (const prop of ['name', 'width', 'height', 'source', 'fills', 'strokes', 'characters', 'hidden', 'fontFamily', 'fontSize', 'fontWeight', 'align', 'verticalAlign', 'tokens', 'borderRadius']) copy[prop] = original[prop]
    for (const child of original.children) clone(child, copy)
    return copy
  }

  function set(path, order, targetPage, library) {
    const container = shape('board', targetPage.root)
    container.name = path
    const members = []
    const variants = {
      id: container.id, libraryId: library.id,
      // Penpot 2.18 exposes this aggregate as an unordered set.
      properties: [...order].reverse(),
      variantComponents: () => [...members],
    }
    function component(board, values) {
      const entry = {
        id: String(++nextId), name: path.split(' / ').at(-1), path: path.split(' / ').slice(0, -1).join(' / '),
        mainInstance: () => board,
        values: Object.fromEntries(order.map(property => [property, values[property]])),
        variants,
        isVariant: () => true,
        get variantProps() { return { ...this.values } },
        setVariantProperty(position, value) {
          assert.equal(penpot.currentPage.id, targetPage.id)
          this.values[order[position]] = value
        },
        addVariant() {
          assert.equal(penpot.currentPage.id, targetPage.id)
          container.width += board.width + 20
          const copy = clone(board, container)
          component(copy, { ...this.values, [order.at(-1)]: `Value ${nextId}` })
          if (!omitSelection) penpot.selection = [copy]
          if (failAfterAdd) throw new Error('Penpot interrumpió addVariant después de crear la variante.')
        },
        remove() {
          members.splice(members.indexOf(this), 1)
          library.components.splice(library.components.indexOf(this), 1)
          board.remove()
        },
      }
      members.push(entry)
      library.components.push(entry)
      return entry
    }
    return {
      container, members, variants,
      add: values => component(shape('board', container), values),
    }
  }

  const penpot = {
    currentPage: start, currentFile: { id: local.id, name: 'Prueba', pages: [start, iconPage, buttonPage] },
    selection: [], library: { local, connected: connected ? [shared] : [] },
    async openPage(page) { visits.push(page.id); this.currentPage = page; this.selection = [] },
    history: { undoBlockBegin: () => ++undoCount, undoBlockFinish: () => --undoCount },
    ui: { onMessage: callback => { handler = callback }, sendMessage: reply => replies.push(reply), open: () => {} },
    createShapeFromSvg: () => {
      if (++imports === failSvg) return null
      const group = shape('group')
      const path = shape('path', group)
      path.fills = [{ fillColor: '#000000' }]
      return group
    },
  }
  const other = shape('board', start.root)
  penpot.selection = [other]
  const icons = set('Iconos / Navegacion', ['Color', 'Icono', 'Estilo'], iconPage, local)
  const buttons = set('Navegación / Botón', ['Formato', 'Estado', 'Icono'], buttonPage, connected ? shared : local)
  const decor = set('Otros / Adornos', ['Tipo'], buttonPage, local).add({ Tipo: 'Marca' })
  for (const Icono of ['Inicio', 'Avisos']) {
    const sources = iconMatrix.map(values => {
      const member = icons.add({ Icono, ...values })
      shape('path', member.mainInstance()).name = 'Trazado previo'
      return member
    })
    for (const [index, values] of buttonMatrix.entries()) {
      const member = buttons.add({ Icono, ...values })
      const board = member.mainInstance()
      board.width = 148 + index
      board.height = 40 + index
      board.borderRadius = 8
      board.fills = [{ fillColor: index === 0 ? '#23aee0' : '#822dcc' }]
      const label = shape('text', board)
      Object.assign(label, { characters: Icono, hidden: values.Formato === 'Compacto', fontFamily: 'Inter', fontSize: '14',
        fontWeight: '700', align: 'left', verticalAlign: 'center', tokens: { fill: 'color.etiqueta' }, fills: [{ fillColor: '#ffffff' }] })
      const slot = shape('board', shape('group', board))
      slot.name = 'Gráfico interior'
      slot.source = sources[index % sources.length]
      slot.width = slot.height = 20
      shape('board', board).source = decor
      if (ambiguousSlots) shape('board', board).source = slot.source
    }
  }
  runInNewContext(bundle, { penpot, setTimeout, Error })
  return {
    penpot, icons, buttons, applied, visits, shapes, other,
    undoCount: () => undoCount,
    send: async message => { await handler(message); return replies.at(-1) },
  }
}

const catalog = env => env.send({ type: 'catalog', id: 0 })
const validate = async (env, overrides = {}) => {
  const name = 'Carrito'
  const templateId = (await catalog(env)).catalog.preferredTemplateId
  return env.send({ type: 'validate', id: 1, draft: {
    name, svgs: { Contorno: svg, Sólido: svg }, tokens: {}, templateId, ...overrides,
  } })
}
const generate = env => env.send({ type: 'generate', id: 2, ticket: 1 })

function matrix(members, expected) {
  assert.equal(members.length, expected.length)
  for (const combination of expected) {
    const matches = members.filter(member => Object.entries(combination).every(([key, value]) => member.variantProps[key] === value))
    assert.equal(matches.length, 1, JSON.stringify(combination))
  }
}

test('detecta un conjunto de 18 variantes y amplía sus dos contenedores nativos', async () => {
  const env = editor()
  const originalIcons = [...env.icons.members]
  const originalButtons = [...env.buttons.members]
  const originalValues = originalButtons.map(button => button.variantProps)
  const token = { name: 'color.icono.negro', type: 'color', resolvedValueString: '#000000' }
  env.penpot.library.local.tokens.sets.push({ active: true, tokens: [token] })
  const discovered = (await catalog(env)).catalog
  assert.equal(discovered.templates.length, 1)
  assert.match(discovered.templates[0].label, /Navegación \/ Botón/)
  assert.equal(discovered.preferredTemplateId, discovered.templates[0].id)
  const samples = discovered.templates[0].samples
  assert.equal(samples['movil:activo'].background, '#23aee0')
  assert.equal(samples['extendido:activo'].background, '#822dcc')
  assert.equal(samples['compacto:activo'].label, null)
  assert.equal((await validate(env, { tokens: { Negro: token.name } })).type, 'validated')
  assert.deepEqual(env.visits, [])
  assert.equal((await generate(env)).type, 'generated')
  assert.equal(env.icons.members.length, 18)
  assert.equal(env.buttons.members.length, 27)
  assert.deepEqual(env.buttons.members.slice(0, 18), originalButtons)
  assert.deepEqual(env.icons.members.slice(0, 12), originalIcons)
  assert.deepEqual(originalButtons.map(button => button.variantProps), originalValues)
  assert.deepEqual([...env.shapes.values()].filter(shape => shape.name === 'Navegación / Botón'), [env.buttons.container])
  const icons = env.icons.members.filter(component => component.values.Icono === 'Carrito')
  const buttons = env.buttons.members.filter(component => component.values.Icono === 'Carrito')
  matrix(icons, iconMatrix)
  matrix(buttons, buttonMatrix)
  assert.ok(icons.every(icon => icon.mainInstance().width === 24 && icon.mainInstance().height === 24))
  for (const [index, button] of buttons.entries()) {
    const board = button.mainInstance()
    const slot = board.children.find(child => child.type === 'group').children[0]
    assert.ok(icons.includes(slot.source))
    assert.equal(slot.source.values.Estilo, iconMatrix[index % iconMatrix.length].Estilo)
    assert.equal(slot.source.values.Color, iconMatrix[index % iconMatrix.length].Color)
    assert.deepEqual([slot.width, slot.height], [24, 24])
    const label = board.children.find(child => child.type === 'text')
    const original = originalButtons[index].mainInstance().children.find(child => child.type === 'text')
    assert.equal(label.characters, 'Carrito')
    assert.equal(original.characters, 'Inicio')
    for (const property of ['hidden', 'fontFamily', 'fontSize', 'fontWeight', 'align', 'verticalAlign', 'tokens', 'fills']) {
      assert.deepEqual(label[property], original[property])
    }
    assert.deepEqual([board.width, board.height], [148 + index, 40 + index])
  }
  assert.deepEqual(env.visits, ['icons', 'buttons', 'start'])
  assert.equal(env.penpot.selection[0], env.other)
  assert.equal(env.applied.filter(item => item.token === token.name).length, 2)
  assert.match((await validate(env, { name: ' CÁRRITO ' })).message, /Ya existe/)
  assert.equal(env.undoCount(), 0)
})

test('valida sin escribir cuando el vínculo es ambiguo o el conjunto es de solo lectura', async () => {
  const ambiguous = editor({ ambiguousSlots: true })
  assert.equal((await catalog(ambiguous)).catalog.templates.length, 1)
  assert.match((await validate(ambiguous)).message, /instancia de icono única/)
  assert.equal(ambiguous.buttons.members.length, 18)
  const readOnly = editor({ connected: true })
  assert.equal((await catalog(readOnly)).catalog.templates.length, 1)
  assert.match((await validate(readOnly)).message, /Abre «Comic Shop compartida»/)
  assert.equal(readOnly.buttons.members.length, 18)
})

test('limpia únicamente las variantes nuevas si falla un SVG y rechaza un cambio de página', async () => {
  const env = editor({ failSvg: 2 })
  const originals = [...env.shapes.values()]
  assert.equal((await validate(env)).type, 'validated')
  assert.match((await generate(env)).message, /importar el SVG/)
  assert.deepEqual([...env.shapes.values()], originals)
  assert.equal(env.icons.members.length, 12)
  assert.equal(env.buttons.members.length, 18)
  assert.equal(env.undoCount(), 0)
  assert.equal(env.penpot.currentPage.id, 'start')
  assert.equal((await validate(env)).type, 'validated')
  env.penpot.currentPage = env.penpot.currentFile.pages[2]
  assert.match((await generate(env)).message, /Cambiaste de archivo o página/)
  assert.deepEqual([...env.shapes.values()], originals)
})

test('retira las nuevas variantes de ambos conjuntos si falla la sustitución en otra página', async () => {
  const env = editor({ failSwap: true })
  const originals = [...env.shapes.values()]
  assert.equal((await validate(env)).type, 'validated')
  assert.match((await generate(env)).message, /rechazó la sustitución/)
  assert.deepEqual([...env.shapes.values()], originals)
  assert.equal(env.buttons.members.length, 18)
  assert.equal(env.icons.members.length, 12)
  assert.equal(env.icons.container.width, 24)
  assert.equal(env.buttons.container.width, 24)
  assert.equal(env.penpot.currentPage.id, 'start')
  assert.equal(env.undoCount(), 0)
})

test('reconoce una copia sin selección y la retira si Penpot interrumpe addVariant después de escribir', async () => {
  const unselected = editor({ omitSelection: true })
  assert.equal((await validate(unselected)).type, 'validated')
  assert.equal((await generate(unselected)).type, 'generated')
  assert.equal(unselected.buttons.members.length, 27)
  const interrupted = editor({ omitSelection: true, failAfterAdd: true })
  const originals = [...interrupted.shapes.values()]
  assert.equal((await validate(interrupted)).type, 'validated')
  assert.match((await generate(interrupted)).message, /interrumpió addVariant/)
  assert.deepEqual([...interrupted.shapes.values()], originals)
  assert.equal(interrupted.icons.container.width, 24)
  assert.equal(interrupted.icons.members.length, 12)
  assert.equal(interrupted.buttons.members.length, 18)
  assert.equal(interrupted.undoCount(), 0)
})
