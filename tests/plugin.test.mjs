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
      findShapes: ({ type }) => [...shapes.values()].filter(shape => shape.pageId === id && shape.type === type),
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
      isComponentHead() { return !!this.source || !!this.main },
      isComponentMainInstance() { return !!this.main },
      isVariantContainer() { return !!this.variants },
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
      currentValues: name => [...new Set(members.map(member => member.variantProps[name]))],
    }
    container.variants = variants
    function component(board, values) {
      const entry = {
        id: String(++nextId), libraryId: library.id, name: path.split(' / ').at(-1), path: path.split(' / ').slice(0, -1).join(' / '),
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
      board.main = entry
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
    version: '2.18.0-simulado', currentPage: start, currentFile: { id: local.id, name: 'Prueba', pages: [start, iconPage, buttonPage] },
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
    penpot, icons, buttons, applied, visits, shapes, other, shape,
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

const diagnose = async env => {
  const reply = await env.send({ type: 'diagnose', id: 90 })
  assert.equal(reply.type, 'diagnostic', reply.message)
  return JSON.parse(JSON.stringify(reply.report))
}

const auditedButtons = report => report.variantSets.find(set => set.normalizedPath === 'navegacion/boton')

test('diagnostica el catálogo, las dos páginas, los vínculos y los textos ocultos sin escribir', async () => {
  const env = editor()
  const start = env.penpot.currentPage
  const original = [...env.shapes.values()].map(shape => [shape.id, shape.name, shape.characters, shape.children.map(child => child.id)])
  const selection = env.penpot.selection
  const local = env.penpot.library.local
  Object.freeze(local.tokens.sets)
  Object.defineProperty(env.penpot, 'selection', { get: () => selection, set: () => assert.fail('selección modificada') })
  env.penpot.openPage = () => assert.fail('página modificada')
  env.penpot.createShapeFromSvg = () => assert.fail('SVG importado')
  env.penpot.history.undoBlockBegin = () => assert.fail('transacción iniciada')
  for (const component of local.components) {
    component.addVariant = component.remove = component.setVariantProperty = () => assert.fail('variante modificada')
  }
  const report = await diagnose(env)
  assert.equal(report.pluginVersion, 'v0.1.3')
  assert.equal(report.api.penpotVersion, '2.18.0-simulado')
  assert.equal(report.api.effectiveEditPermission, null)
  assert.equal(report.document.activePage.id, 'start')
  assert.equal(report.summary.localComponents, 31)
  const buttons = auditedButtons(report)
  assert.equal(buttons.pagesInCurrentFile[0].id, 'buttons')
  assert.equal(buttons.variantCount, 18)
  assert.equal(buttons.apiVariantCount, 18)
  assert.deepEqual(buttons.properties.apiOrder, ['Icono', 'Estado', 'Formato'])
  assert.deepEqual(buttons.combinations[0].properties.order, ['Formato', 'Estado', 'Icono'])
  assert.deepEqual(buttons.properties.entries[0].values.map(entry => entry.original), ['Inicio', 'Avisos'])
  assert.equal(buttons.compatibility.inCatalog, true)
  assert.equal(buttons.compatibility.families.filter(family => family.complete).length, 2)
  const compact = buttons.combinations.find(combination => combination.format === 'compacto')
  assert.equal(compact.labels[0].hidden, true)
  const source = report.libraries[0].components.find(component => component.id === compact.componentId)
  const group = source.mainInstance.layers.children.find(shape => shape.type === 'group')
  assert.equal(group.children[0].isComponentHead, true)
  assert.equal(group.children[0].isComponentCopyInstance, true)
  assert.equal(group.children[0].linkedComponent.setId, env.icons.container.id)
  assert.equal(group.children[0].linkedComponent.variantProps.available, true)
  assert.equal(source.mainInstance.layers.children.find(shape => shape.type === 'text').effectivelyHidden, true)
  assert.equal(report.errors.length, 0)
  assert.equal(env.penpot.currentPage, start)
  assert.deepEqual([...env.shapes.values()].map(shape => [shape.id, shape.name, shape.characters, shape.children.map(child => child.id)]), original)
  assert.deepEqual(env.applied, [])
  assert.deepEqual(env.visits, [])
})

test('distingue propiedades inesperadas, combinaciones faltantes y metadatos ausentes', async () => {
  const env = editor()
  env.buttons.variants.properties = ['Icono', 'Estado', 'Orientación']
  env.buttons.members[0].values.Estado = 'Indefinido'
  const missing = env.buttons.members[1]
  missing.variants = null
  env.buttons.members[2].isVariant = () => false
  const report = await diagnose(env)
  const buttons = auditedButtons(report)
  assert.deepEqual(buttons.compatibility.missingProperties, ['formato'])
  assert.deepEqual(buttons.compatibility.unexpectedProperties, ['Orientación'])
  assert.equal(buttons.compatibility.schemaMatches, false)
  assert.equal(buttons.compatibility.inCatalog, false)
  assert.equal(buttons.combinations.find(record => record.state === 'indefinido').stateRecognized, false)
  assert.ok(buttons.compatibility.families.find(family => family.icon === 'inicio').missing.includes('movil:activo'))
  assert.equal(buttons.apiVariantCount, 18)
  assert.equal(buttons.variantCount, 16)
  assert.equal(report.libraries[0].components.find(component => component.id === missing.id).catalogGate, 'variants no disponible')
})

test('registra fallos aislados de la API, redacta datos y conserva la biblioteca conectada', async () => {
  const env = editor({ connected: true })
  env.buttons.variants.currentValues = () => { throw new Error('denegado authorization=tokenprivado https://ejemplo.test/?key=secreto') }
  Object.defineProperty(env.buttons.members[0], 'variantProps', { get: () => { throw new Error('fallo variantProps') } })
  const label = env.buttons.members[1].mainInstance().children[0]
  label.characters = 'Contacta contacto@ejemplo.test o envía token=privado'
  const report = await diagnose(env)
  assert.equal(report.summary.connectedComponents, 18)
  assert.equal(auditedButtons(report).compatibility.editing.connectedLibrary, true)
  assert.equal(report.catalog, null)
  assert.ok(report.errors.some(error => error.operation === 'readCatalog()'))
  assert.ok(report.errors.some(error => error.operation.startsWith('Variants.currentValues(')))
  assert.ok(report.errors.some(error => error.operation === 'variantProps'))
  assert.ok(report.libraries[0].components.length)
  assert.doesNotMatch(JSON.stringify(report), /contacto@ejemplo|tokenprivado|token=privado|key=secreto/)
})

test('encuentra contenedores visibles en páginas aunque falten sus componentes en la biblioteca', async () => {
  const env = editor()
  const library = env.penpot.library.local
  library.components = library.components.filter(component => !env.buttons.members.includes(component))
  const report = await diagnose(env)
  const buttons = auditedButtons(report)
  assert.ok(buttons.discoveries.some(source => source.startsWith('Page.findShapes')))
  assert.equal(buttons.variantCount, 0)
  assert.equal(buttons.apiVariantCount, 18)
  assert.equal(buttons.variantComponents.outsideLibraryInventory.length, 18)
  assert.equal(buttons.compatibility.inCatalog, false)
  assert.match(buttons.compatibility.reasons[0], /Ningún componente de Library.components/)
})

test('puede ejecutarse después de validar sin invalidar el ticket del generador', async () => {
  const env = editor()
  assert.equal((await validate(env)).type, 'validated')
  assert.equal((await diagnose(env)).summary.catalogTemplates, 1)
  assert.equal((await generate(env)).type, 'generated')
})

test('Penpot 2.20: expande los representantes y deduplica la biblioteca local y las variantes', async () => {
  const env = editor()
  env.penpot.version = '2.20.0'
  const local = env.penpot.library.local
  const components = local.components
  Object.defineProperty(local, 'components', { get: () => [...new Map(
    components.map(component => [component.variants.id, component]),
  ).values()] })
  env.penpot.library.connected = [{ id: local.id, name: 'Copia conectada', components: [env.buttons.members[0]] }]
  for (const set of [env.icons, env.buttons]) {
    set.variants.variantComponents = () => [...set.members, ...set.members]
  }
  const { catalog: resources } = await catalog(env)
  assert.equal(resources.templates.length, 1)
  assert.match(resources.templates[0].label, /^Comic Shop · Navegación \/ Botón$/)
  const sets = (await diagnose(env)).variantSets
  assert.equal(sets.find(set => set.normalizedPath === 'iconos/navegacion').combinations.length, 12)
  assert.equal(sets.find(set => set.normalizedPath === 'navegacion/boton').combinations.length, 18)
  assert.equal((await validate(env)).type, 'validated')
  assert.equal((await generate(env)).type, 'generated')
  assert.equal(env.icons.members.length, 18)
  assert.equal(env.buttons.members.length, 27)
  assert.match((await validate(env, { name: 'Inicio' })).message, /Ya existe/)
  const original = [...env.shapes.values()]
  const createSvg = env.penpot.createShapeFromSvg
  let imports = 0
  env.penpot.createShapeFromSvg = () => ++imports === 2 ? null : createSvg()
  assert.equal((await validate(env, { name: 'Buscar' })).type, 'validated')
  assert.match((await generate(env)).message, /importar el SVG/)
  assert.deepEqual([...env.shapes.values()], original)
})
