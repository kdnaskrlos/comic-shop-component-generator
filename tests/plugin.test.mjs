import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const bundle = readFileSync(new URL('../dist/plugin.js', import.meta.url), 'utf8')
const svg = '<svg width="24" height="24"><path fill="currentColor" d="M0 0h12v12z"/></svg>'
const name = 'Carrito'
const draft = (overrides = {}) => ({ name, svgs: { Contorno: svg, Sólido: svg }, tokens: {}, templateId: '', ...overrides })

function editor({ failSvg = 0 } = {}) {
  let nextId = 0
  let imported = 0
  let handler
  let undoCount = 0
  const shapes = new Map()
  const components = []
  const replies = []
  const root = { children: [] }
  const applied = []
  const local = { id: 'local', name: 'Prueba', tokens: { sets: [] }, components }
  const page = { id: 'page', name: 'Iconos', root, findShapes: () => [...shapes.values()].filter(shape => shape.type === 'board'), getShapeById: id => shapes.get(id) }

  function shape(type, parent = root) {
    const item = {
      id: String(++nextId), name: '', type, children: [], parent, width: 24, height: 24, x: 0, y: 0,
      fills: [], strokes: [], tokens: {},
      resize(width, height) { this.width = width; this.height = height },
      appendChild(child) {
        child.parent.children = child.parent.children.filter(member => member !== child)
        this.children.push(child)
        child.parent = this
      },
      isVariantContainer() { return !!this.variants },
      isComponentCopyInstance() { return !!this.source },
      isComponentHead() { return !!this.source },
      component() { return this.source },
      applyToken(token, properties) { applied.push({ id: this.id, token: token.name, properties }) },
      swapComponent(target) { this.source = target },
      remove() {
        for (const child of [...this.children]) child.remove()
        this.parent.children = this.parent.children.filter(member => member !== this)
        shapes.delete(this.id)
      },
    }
    parent.children.push(item)
    shapes.set(item.id, item)
    return item
  }

  function createComponent([board]) {
    const component = {
      id: String(++nextId),
      get name() { return board.name.split(' / ').at(-1) },
      get path() { return board.name.split(' / ').slice(0, -1).join(' / ') },
      mainInstance: () => board,
      instance() {
        const instance = shape('board')
        instance.source = this
        instance.resize(board.width, board.height)
        for (const child of board.children.filter(item => item.source)) {
          const copy = shape(child.type, instance)
          copy.name = child.name
          copy.source = child.source
        }
        return instance
      },
      isVariant() { return !!this.variants },
      setVariantProperty(index, value) { this.values[index] = value },
      get variantProps() { return Object.fromEntries(this.variants.properties.map((prop, i) => [prop, this.values[i]])) },
      remove() { components.splice(components.indexOf(this), 1); board.remove() },
    }
    board.main = component
    components.push(component)
    return component
  }

  function variantContainer(boards) {
    const container = shape('board')
    const members = boards.map(board => board.main)
    container.variants = {
      id: container.id,
      properties: ['Propiedad 1'],
      variantComponents: () => members,
      addProperty() { this.properties.push('Propiedad 2') },
      renameProperty(index, label) { this.properties[index] = label },
    }
    for (const [index, board] of boards.entries()) {
      container.appendChild(board)
      board.main.variants = container.variants
      board.main.values = [String(index), 'Valor 1']
    }
    return container
  }

  local.createComponent = createComponent
  const penpot = {
    currentPage: page, currentFile: { id: 'file', name: 'Prueba' }, library: { local, connected: [] },
    viewport: { center: { x: 0, y: 0 } },
    history: { undoBlockBegin: () => ++undoCount, undoBlockFinish: () => --undoCount },
    ui: { onMessage: callback => { handler = callback }, sendMessage: reply => replies.push(reply), open: () => {} },
    createBoard: () => shape('board'),
    createText: () => shape('text'),
    createShapeFromSvg: () => {
      if (++imported === failSvg) return null
      const group = shape('group')
      const path = shape('path', group)
      path.fills = [{ fillColor: '#171717' }]
      return group
    },
    createVariantFromComponents: variantContainer,
  }
  runInNewContext(bundle, { penpot, setTimeout })
  return {
    penpot, root, components, replies, shapes, applied, shape, createComponent, variantContainer,
    undoCount: () => undoCount,
    send: async message => { await handler(message); return replies.at(-1) },
  }
}

const validate = (env, input = draft()) => env.send({ type: 'validate', id: 1, draft: input })
const generate = env => env.send({ type: 'generate', id: 2, ticket: 1 })

function assertMatrix(container, expectedProperties, combinations) {
  assert.deepEqual(container.variants.properties, expectedProperties)
  const actual = container.variants.variantComponents().map(component => component.values.join('|'))
  assert.equal(new Set(actual).size, combinations.length)
  for (const combination of combinations) assert.ok(actual.includes(combination))
}

test('el flujo registra dos conjuntos nativos, enlaza botones y detecta duplicados', async () => {
  const env = editor()
  const token = { name: 'color.icono.negro', type: 'color', resolvedValueString: '#171717' }
  env.penpot.library.local.tokens.sets.push({ active: true, tokens: [token] })
  const validation = await validate(env, draft({ tokens: { Negro: token.name } }))
  assert.equal(validation.type, 'validated')
  assert.equal(env.shapes.size, 0)
  assert.equal((await generate(env)).type, 'generated')
  assert.equal(env.components.length, 15)
  const [icons, buttons] = Array.from(env.penpot.selection)
  assertMatrix(icons, ['Estilo', 'Color'], ['Contorno', 'Sólido'].flatMap(style => ['Negro', 'Blanco', 'Gris'].map(color => `${style}|${color}`)))
  assertMatrix(buttons, ['Estado', 'Formato'], ['Móvil', 'Compacto', 'Extendido'].flatMap(format => ['Activo', 'Inactivo', 'Hover'].map(state => `${state}|${format}`)))
  assert.ok(icons.children.every(icon => icon.width === 24 && icon.height === 24))
  assert.ok(buttons.children.every(button => button.children.some(child => icons.children.includes(child.source?.mainInstance()))))
  assert.equal(env.applied.filter(item => item.token === token.name).length, 2)
  assert.match((await validate(env, draft({ name: ' CÁRRITO ' }))).message, /Ya existen/)
  assert.equal(env.undoCount(), 0)
})

test('usa las nueve variantes de una plantilla y reemplaza su instancia Icono', async () => {
  const env = editor()
  const sourceIcon = env.createComponent([env.shape('board')])
  const templates = []
  for (let i = 0; i < 9; i++) {
    const board = env.shape('board')
    board.name = 'Plantillas / Base'
    const slot = sourceIcon.instance()
    slot.name = 'Icono'
    board.appendChild(slot)
    env.createComponent([board])
    templates.push(board)
  }
  const source = env.variantContainer(templates)
  source.variants.properties.push('Formato')
  source.variants.properties[0] = 'Estado'
  source.variants.variantComponents().forEach((component, index) => {
    component.values = [['Activo', 'Inactivo', 'Hover'][index % 3], ['Móvil', 'Compacto', 'Extendido'][Math.floor(index / 3)]]
  })
  const catalog = await env.send({ type: 'catalog', id: 0 })
  const [template] = catalog.catalog.templates
  assert.ok(template)
  assert.equal((await validate(env, draft({ templateId: template.id }))).type, 'validated')
  assert.equal((await generate(env)).type, 'generated')
  const [icons, buttons] = Array.from(env.penpot.selection)
  for (const button of buttons.children) {
    const [instance] = button.children
    assert.ok(source.variants.variantComponents().includes(instance.source))
    assert.ok(icons.children.includes(instance.children[0].source.mainInstance()))
  }
})

test('preserva los recursos originales si importa un lote incompleto o cambia el destino', async () => {
  const env = editor({ failSvg: 2 })
  const original = env.shape('board')
  assert.equal((await validate(env)).type, 'validated')
  assert.match((await generate(env)).message, /importar el SVG/)
  assert.deepEqual([...env.shapes.values()], [original])
  assert.equal(env.components.length, 0)
  assert.equal(env.undoCount(), 0)
  assert.equal((await validate(env)).type, 'validated')
  env.penpot.currentPage = { ...env.penpot.currentPage, id: 'otro' }
  assert.match((await generate(env)).message, /Cambiaste de archivo o página/)
  assert.deepEqual([...env.shapes.values()], [original])
})
