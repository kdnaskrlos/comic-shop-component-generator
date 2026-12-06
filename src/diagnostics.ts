import type { Board, LibraryComponent, LibraryVariantComponent, Page, Shape, VariantContainer, Variants } from '@penpot/plugin-types'
import manifest from '../public/manifest.json'
import { buttonKey, buttonVariants, formats, key, pathKey, pluginVersion, states } from './model'
import { buttonPath, buttonTemplates, hasMixedTextStyle, hasProperties, iconPath, instanceHeads, labelsIn, pickSlot, readCatalog, templateFamily, uniqueVariantMembers, type VariantSet } from './penpot-document'

const required = ['icono', 'estado', 'formato']
const writeRequested = ['content:write', 'library:write'].every(permission => manifest.permissions.includes(permission))
const expected = buttonVariants.map(({ format, state }) => buttonKey(format, state))
const layerLimit = 20000
const maxDepth = 100

type Scalar = string | number | boolean | null

// Layer text and API errors can contain pasted data. Retain diagnostic context without exporting common secrets or contact details.
function scrub(value: string, max = 600): string {
  const safe = value
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[clave omitida]')
    .replace(/\b(?:https?|wss?):\/\/[^\s<>"']+/gi, '[URL omitida]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[correo omitido]')
    .replace(/\b(?:bearer\s+|(?:token|password|contraseña|secret|api[-_ ]?key|authorization|cookie)\s*[:=]\s*)["']?[^\s,;"']+/gi, '[credencial omitida]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|sk-[A-Za-z0-9_-]{16,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, '[credencial omitida]')
  return safe.length > max ? `${safe.slice(0, max)}… [truncado]` : safe
}

function scalar(value: unknown): Scalar {
  if (typeof value === 'string') return scrub(value)
  if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value
  return null
}

function normalize(value: unknown): string | null {
  return typeof value === 'string' ? scrub(key(value)) : null
}

export function readDiagnostics() {
  const errors: { resource: string; operation: string; message: string }[] = []
  function attempt<T>(resource: string, operation: string, read: () => T): T | null {
    try {
      return read() ?? null
    } catch (error) {
      const message = typeof error === 'object' && error && 'message' in error ? error.message : error
      errors.push({ resource: scrub(resource), operation: scrub(operation), message: scrub(typeof message === 'string' ? message : 'Error de API sin mensaje.') })
      return null
    }
  }

  function collection<T>(resource: string, operation: string, read: () => Iterable<T> | null | undefined) {
    const items: T[] = []
    const representation = attempt(resource, operation, () => {
      const result = read()
      if (result == null) return 'ausente'
      if (typeof result[Symbol.iterator] !== 'function' || typeof result === 'string') return typeof result
      for (const entry of result) items.push(entry)
      return Array.isArray(result) ? 'array' : 'iterable'
    })
    return { items, representation }
  }

  const file = attempt('Penpot', 'currentFile', () => penpot.currentFile)
  const currentPage = attempt('Penpot', 'currentPage', () => penpot.currentPage)
  const pageReads = file ? collection('Documento', 'File.pages', () => file.pages) : { items: [], representation: null }
  const pageId = (page: Page) => attempt('Página', 'Page.id', () => page.id)
  const describePage = (page: Page) => ({ id: scalar(pageId(page)), name: scalar(attempt('Página', 'Page.name', () => page.name)) })
  const pages = [...pageReads.items]
  if (currentPage && !pages.some(page => pageId(page) === pageId(currentPage))) pages.push(currentPage)
  const pageLookup = new Map<string, ReturnType<typeof describePage>[]>()
  function locate(id: string | null) {
    if (!id) return []
    const cached = pageLookup.get(id)
    if (cached) return cached
    const found = pages.filter(page => attempt(id, 'Page.getShapeById', () => page.getShapeById(id)))
      .map(describePage)
    pageLookup.set(id, found)
    return found
  }

  function readVariantProps(component: LibraryComponent, resource: string) {
    const data = attempt(resource, 'variantProps', () => (component as LibraryVariantComponent).variantProps)
    const entries = data && typeof data === 'object' ? attempt(resource, 'Object.entries(variantProps)', () => Object.entries(data)) : null
    const original = entries?.map(([name, value]) => ({ name: scrub(name), value: scalar(value), type: typeof value })) ?? []
    const normalized = [...new Map(entries?.map(([name, value]) => [key(name), value ?? '']) ?? [])]
      .map(([name, value]) => ({ name: scrub(name), value: normalize(value) }))
    return { available: entries !== null, representation: data === null ? 'ausente' : Array.isArray(data) ? 'array' : typeof data, order: original.map(entry => entry.name), original, normalized }
  }

  const linkedMemo = new Map<string, ReturnType<typeof readLinked>>()
  function readLinked(component: LibraryComponent, id: string | null, resource: string) {
    const variant = attempt(resource, 'linked.isVariant()', () => component.isVariant())
    const metadata = attempt(resource, 'linked.variants', () => (component as LibraryVariantComponent).variants)
    return {
      id: scalar(id), name: scalar(attempt(resource, 'linked.name', () => component.name)),
      path: scalar(attempt(resource, 'linked.path', () => component.path)),
      libraryId: scalar(attempt(resource, 'linked.libraryId', () => component.libraryId)),
      isVariant: variant, setId: metadata ? scalar(attempt(resource, 'linked.variants.id', () => metadata.id)) : null,
      variantProps: readVariantProps(component, resource),
    }
  }

  let layersRead = 0
  let treesTruncated = 0
  interface Layer {
    id: Scalar; name: Scalar; type: Scalar; width: Scalar; height: Scalar; hidden: boolean | null; visible: boolean | null;
    effectivelyHidden: boolean | null; text: Scalar; isComponentHead: boolean | null;
    isComponentCopyInstance: boolean | null; isComponentMainInstance: boolean | null;
    linkedComponent: ReturnType<typeof readLinked> | null; children: Layer[]; childCollection: string | null;
  }
  function layer(shape: Shape, resource: string, depth = 0, ancestorHidden = false, ancestors = new Set<string>()): Layer | null {
    if (depth >= maxDepth || layersRead >= layerLimit) {
      treesTruncated++
      return null
    }
    const id = attempt(resource, 'Shape.id', () => shape.id)
    if (id && ancestors.has(id)) {
      treesTruncated++
      return null
    }
    layersRead++
    const type = attempt(resource, 'Shape.type', () => shape.type)
    const hidden = attempt(resource, 'Shape.hidden', () => shape.hidden)
    const visible = attempt(resource, 'Shape.visible', () => shape.visible)
    const opacity = attempt(resource, 'Shape.opacity', () => shape.opacity)
    const effectivelyHidden = ancestorHidden || hidden === true || visible === false || opacity === 0
    const component = attempt(resource, 'Shape.component()', () => shape.component())
    const linkedId = component ? attempt(resource, 'linked.id', () => component.id) : null
    let linkedComponent = linkedId ? linkedMemo.get(linkedId) ?? null : null
    if (component && !linkedComponent) {
      linkedComponent = readLinked(component, linkedId, resource)
      if (linkedId) linkedMemo.set(linkedId, linkedComponent)
    }
    const childReads = collection(resource, 'Shape.children', () => 'children' in shape ? shape.children : undefined)
    const childAncestors = id ? new Set([...ancestors, id]) : ancestors
    return {
      id: scalar(id), name: scalar(attempt(resource, 'Shape.name', () => shape.name)), type: scalar(type),
      width: scalar(attempt(resource, 'Shape.width', () => shape.width)), height: scalar(attempt(resource, 'Shape.height', () => shape.height)),
      hidden, visible, effectivelyHidden: effectivelyHidden ? true : hidden === null && visible === null ? null : false,
      text: type === 'text' ? scalar(attempt(resource, 'Text.characters', () =>
        (shape as Extract<Shape, { type: 'text' }>).characters.replace(/(?:\+\d{1,3}[ .-]+)?(?:\(?\d{2,4}\)?[ .-]+){1,3}\d{4}(?!\d)/g, '[teléfono omitido]'),
      )) : null,
      isComponentHead: attempt(resource, 'Shape.isComponentHead()', () => shape.isComponentHead()),
      isComponentCopyInstance: attempt(resource, 'Shape.isComponentCopyInstance()', () => shape.isComponentCopyInstance()),
      isComponentMainInstance: attempt(resource, 'Shape.isComponentMainInstance()', () => shape.isComponentMainInstance()),
      linkedComponent, childCollection: childReads.representation,
      children: childReads.items.flatMap(child => {
        const result = layer(child, `${resource}/capa`, depth + 1, effectivelyHidden, childAncestors)
        return result ? [result] : []
      }),
    }
  }

  function inspectComponent(component: LibraryComponent, resource: string, includeTree = false) {
    const id = attempt(resource, 'LibraryComponent.id', () => component.id)
    const name = attempt(resource, 'LibraryComponent.name', () => component.name)
    const path = attempt(resource, 'LibraryComponent.path', () => component.path)
    const fullPath = [path, name].filter(Boolean).join(' / ')
    const isVariant = attempt(resource, 'LibraryComponent.isVariant()', () => component.isVariant())
    const metadata = attempt(resource, 'LibraryVariantComponent.variants', () => (component as LibraryVariantComponent).variants)
    const metadataId = metadata ? attempt(resource, 'Variants.id', () => metadata.id) : null
    const main = attempt(resource, 'LibraryComponent.mainInstance()', () => component.mainInstance())
    const mainId = main ? attempt(resource, 'mainInstance.id', () => main.id) : null
    const mainType = main ? attempt(resource, 'mainInstance.type', () => main.type) : null
    return {
      id: scalar(id), name: scalar(name), path: scalar(path), fullPath: scrub(fullPath), normalizedPath: scrub(pathKey(fullPath)),
      libraryId: scalar(attempt(resource, 'LibraryComponent.libraryId', () => component.libraryId)),
      type: isVariant === true ? 'variante' : isVariant === false ? 'componente' : 'desconocido', isVariant,
      metadataAvailable: metadata !== null, setId: scalar(metadataId),
      api: { addVariant: attempt(resource, 'typeof addVariant', () => typeof (component as LibraryVariantComponent).addVariant === 'function'),
        setVariantProperty: attempt(resource, 'typeof setVariantProperty', () => typeof (component as LibraryVariantComponent).setVariantProperty === 'function') },
      variantProps: readVariantProps(component, resource),
      catalogGate: isVariant !== true ? 'isVariant() no confirmó la variante' : !metadata ? 'variants no disponible' : !metadataId ? 'id del conjunto no disponible' : 'incluido en el inventario del catálogo',
      mainInstance: main ? { id: scalar(mainId), type: scalar(mainType), pagesInCurrentFile: locate(mainId), layers: includeTree || isVariant || metadata ? layer(main, resource) : null } : null,
      metadata, metadataId, proxy: component,
    }
  }

  const local = attempt('Biblioteca', 'library.local', () => penpot.library.local)
  const connected = collection('Biblioteca', 'library.connected', () => penpot.library.connected)
  const connectedIds = new Set<string>()
  type Group = { id: string; libraryId: string; library: string; path: string; local: boolean; metadata: Variants | null; members: LibraryVariantComponent[]; discoveries: string[] }
  const groups = new Map<string, Group>()
  const inspected = new Map<string, ReturnType<typeof inspectComponent>>()
  const catalogSets: VariantSet[] = []
  const libraries = [...(local ? [{ value: local, local: true }] : []), ...connected.items.map(value => ({ value, local: false }))].map(({ value, local }, index) => {
    const resource = `Biblioteca ${index + 1}`
    const id = attempt(resource, 'Library.id', () => value.id) ?? resource
    const name = attempt(resource, 'Library.name', () => value.name) ?? ''
    if (!local) connectedIds.add(id)
    const reads = collection(resource, 'Library.components', () => value.components)
    return {
      id: scrub(id), name: scrub(name), local, componentCount: reads.items.length, componentCollection: reads.representation,
      components: reads.items.map((component, memberIndex) => {
        const entry = inspectComponent(component, `${resource}/componente ${memberIndex + 1}`)
        if (entry.id && typeof entry.id === 'string') inspected.set(`${id}:${entry.id}`, entry)
        const { metadata, metadataId, proxy: _proxy, ...record } = entry
        if (metadata && metadataId) {
          const setKey = `${id}:${metadataId}`
          const group = groups.get(setKey) ?? { id: metadataId, libraryId: id, library: name, path: entry.fullPath, local, metadata, members: [], discoveries: ['Library.components → component.variants'] }
          if (entry.isVariant === true) group.members.push(component as LibraryVariantComponent)
          groups.set(setKey, group)
        }
        return record
      }),
    }
  })

  const pageBoards = pages.map(page => {
    const info = describePage(page)
    const boards = collection(String(info.id), 'Page.findShapes({type: board})', () => page.findShapes({ type: 'board' }))
    const boardInventory = boards.items.map(shape => {
      const id = attempt(String(info.id), 'Board.id', () => shape.id)
      const name = attempt(String(id), 'Board.name', () => shape.name) ?? ''
      const isVariantContainer = attempt(String(id), 'Board.isVariantContainer()', () => (shape as Board).isVariantContainer())
      const metadata = attempt(String(id), 'VariantContainer.variants', () => (shape as VariantContainer).variants)
      const metadataId = metadata ? attempt(String(id), 'Variants.id', () => metadata.id) : null
      return { id, name, isVariantContainer, metadata, metadataId }
    })
    const containers = boardInventory.flatMap(({ id, name, isVariantContainer, metadata, metadataId }) => {
      if ((!isVariantContainer && !metadata) || !id) return []
      const library = local ? attempt(id, 'Library.local.name', () => local.name) ?? '' : ''
      const libraryId = local ? attempt(id, 'Library.local.id', () => local.id) ?? 'local' : 'local'
      const setKey = `${libraryId}:${metadataId ?? id}`
      const group = groups.get(setKey) ?? { id: metadataId ?? id, libraryId, library, path: name, local: true, metadata, members: [], discoveries: [] }
      group.discoveries.push(isVariantContainer ? 'Page.findShapes → Board.isVariantContainer()' : 'Page.findShapes → Board.variants')
      groups.set(setKey, group)
      return [{ id: scrub(id), name: scrub(name), metadataId: scalar(metadataId), isVariantContainer }]
    })
    return {
      ...info, boardCount: boards.items.length, boardCollection: boards.representation,
      candidateBoards: boardInventory
        .filter(({ name, metadata, isVariantContainer }) => isVariantContainer || metadata || [buttonPath, iconPath].includes(pathKey(name)))
        .map(({ id, name, metadataId, isVariantContainer }) => ({ id: scalar(id), name: scalar(name), metadataId: scalar(metadataId), isVariantContainer })),
      containers,
    }
  })

  for (const [id, group] of groups) {
    if (!group.metadata || !group.members.length) continue
    const metadata = group.metadata
    const members = attempt(id, 'Deduplicar Variants.variantComponents()', () => uniqueVariantMembers(metadata))
    if (members) catalogSets.push({ id, path: group.path, library: group.library, local: group.local, metadata, members })
  }
  const observedCatalog = attempt('Catálogo', 'readCatalog()', () => readCatalog().templates.map(({ id, label }) => ({ id: scrub(id), label: scrub(label) })))
  const iconTargets = catalogSets.filter(set => pathKey(set.path) === iconPath && attempt(set.id, 'hasProperties(icono, estilo, color)', () => hasProperties(set, ['icono', 'estilo', 'color'])))
  const localIconTargets = iconTargets.filter(set => set.local)
  const iconSet = localIconTargets.length === 1 ? localIconTargets[0] : undefined
  const variantSets = [...groups].map(([id, group]) => {
    const propertyReads = collection(id, 'Variants.properties', () => group.metadata?.properties)
    const members = collection(id, 'Variants.variantComponents()', () => group.metadata?.variantComponents())
    const properties = propertyReads.items.map(name => {
      const values = typeof name === 'string' ? collection(id, `Variants.currentValues(${name})`, () => group.metadata?.currentValues(name)) : null
      return { original: scalar(name), normalized: normalize(name), valueRepresentation: values?.representation ?? null,
        values: values?.items.map(value => ({ original: scalar(value), normalized: normalize(value) })) ?? null }
    })
    const apiMembers = members.items.map((member, index) => {
      const memberId = attempt(id, 'variantComponents()[].id', () => member.id)
      const entry = inspected.get(`${group.libraryId}:${scrub(memberId ?? '')}`) ?? inspectComponent(member, `${id}/variantComponents()[${index}]`, true)
      const { metadata: _metadata, metadataId: _metadataId, proxy: _proxy, ...record } = entry
      return record
    })
    const candidates = catalogSets.find(set => set.id === id)
    const schemaMatches = candidates ? attempt(id, 'hasProperties(icono, estado, formato)', () => hasProperties(candidates, required)) : false
    const template = candidates ? attempt(id, 'buttonTemplates()', () => buttonTemplates([candidates])[0]) : null
    const seedFamily = template ? attempt(id, 'templateFamily()', () => templateFamily(template, iconSet)) : null
    const combinations = (candidates?.members ?? group.members).map(member => {
      const memberId = attempt(id, 'LibraryComponent.id', () => member.id)
      const entry = inspected.get(`${group.libraryId}:${scrub(memberId ?? '')}`)
      const properties = entry?.variantProps ?? readVariantProps(member, id)
      const values = new Map(properties.normalized.map(value => [value.name, value.value]))
      const icon = values.get('icono') ?? ''
      const state = values.get('estado') ?? ''
      const format = values.get('formato') ?? ''
      const shape = attempt(id, 'LibraryComponent.mainInstance() para filtros', () => member.mainInstance())
      const board = shape && attempt(id, 'mainInstance.type para filtros', () => shape.type) === 'board' ? shape : null
      const slot = board && iconSet ? attempt(id, 'pickSlot()', () => pickSlot(board, iconSet, icon)) : null
      const slotId = slot ? attempt(id, 'pickSlot().id', () => slot.id) : null
      const nestedCandidates = board ? attempt(id, 'instanceHeads()', () => instanceHeads(board).map(head => ({
        id: scalar(attempt(id, 'nested.id', () => head.id)),
        componentId: scalar(attempt(id, 'nested.component().id', () => head.component()?.id)),
      }))) : null
      const labels = board ? attempt(id, 'labelsIn()', () => labelsIn(board, slotId ?? undefined, icon).map(label => ({
        id: scalar(attempt(id, 'label.id', () => label.id)), name: scalar(attempt(id, 'label.name', () => label.name)),
        hidden: scalar(attempt(id, 'label.hidden', () => label.hidden)), mixedStyle: attempt(id, 'hasMixedTextStyle()', () => hasMixedTextStyle(label)),
      }))) : null
      return {
        componentId: scalar(memberId), properties, icon, state, format, combination: `${format}:${state}`,
        groupedByIcon: Boolean(icon), stateRecognized: states.some(item => key(item) === state), formatRecognized: formats.some(item => key(item) === format),
        nestedCandidates, slot: scalar(slotId), labels,
      }
    })
    const byIcon = new Map<string, Map<string, number>>()
    for (const member of combinations) {
      if (!member.groupedByIcon) continue
      const counts = byIcon.get(member.icon) ?? new Map<string, number>()
      counts.set(member.combination, (counts.get(member.combination) ?? 0) + 1)
      byIcon.set(member.icon, counts)
    }
    const families = [...byIcon].map(([icon, counts]) => ({ icon, combinations: Object.fromEntries(counts), missing: expected.filter(pair => !counts.has(pair)), duplicates: expected.filter(pair => (counts.get(pair) ?? 0) > 1), complete: expected.every(pair => counts.get(pair) === 1) }))
    const setPages = locate(group.id)
    const reasons: string[] = []
    if (!group.members.length) reasons.push('Ningún componente de Library.components confirmó isVariant() y el id de este conjunto.')
    else if (!candidates) reasons.push('No se pudo ampliar el inventario mediante Variants.variantComponents().')
    if (schemaMatches === false) reasons.push('Variantes con esquema distinto de las tres propiedades Icono, Estado y Formato.')
    if (schemaMatches === null) reasons.push('Error al leer o normalizar Variants.properties.')
    if (!families.length) reasons.push('El algoritmo no pudo agrupar miembros por Icono.')
    else if (!families.some(family => family.complete)) reasons.push('Ningún Icono contiene exactamente una variante por cada una de las nueve combinaciones.')
    if (template && observedCatalog && !observedCatalog.some(entry => entry.id === scrub(id))) reasons.push('El conjunto superó los filtros, pero no apareció en readCatalog().')
    if (observedCatalog === null) reasons.push('readCatalog() falló. Consulta la operación registrada.')
    const preflightReasons: string[] = []
    if (!group.local) preflightReasons.push('Conjunto de biblioteca conectada. El generador exige editar el archivo de origen.')
    if (!iconSet) preflightReasons.push('Se requiere un único conjunto local Iconos / Navegación con Icono, Estilo y Color.')
    if (!setPages.length || (iconSet && !locate(attempt(id, 'iconSet.variants.id', () => iconSet.metadata.id)).length)) preflightReasons.push('No se localizaron ambos contenedores en las páginas consultables del archivo.')
    if (setPages.length && currentPage && !setPages.some(page => page.id === scalar(pageId(currentPage)))
      && !attempt(id, 'typeof openPage', () => typeof penpot.openPage === 'function')) preflightReasons.push('El conjunto está en otra página y openPage no está disponible.')
    if (template && !seedFamily?.every(seed => seed?.slot)) preflightReasons.push('No se identificó una instancia de icono única en cada variante de la familia elegida.')
    if (template && !seedFamily?.every(seed => seed?.labels.length)) preflightReasons.push('Faltan etiquetas identificables en la familia elegida.')
    if (seedFamily && attempt(id, 'hasMixedTextStyle()', () => seedFamily.some(seed => seed?.labels.some(hasMixedTextStyle)))) preflightReasons.push('La familia elegida contiene etiquetas con estilos mixtos.')
    return {
      id: scrub(group.id), fullPath: scrub(group.path), normalizedPath: scrub(pathKey(group.path)), libraryId: scrub(group.libraryId), discoveries: group.discoveries,
      metadataAvailable: group.metadata !== null, apiLibraryId: scalar(attempt(id, 'Variants.libraryId', () => group.metadata?.libraryId)),
      pagesInCurrentFile: setPages,
      variantCount: group.members.length, apiVariantCount: members.representation === 'array' || members.representation === 'iterable' ? apiMembers.length : null,
      variantComponents: { representation: members.representation, members: apiMembers.map(member => ({ id: member.id, type: member.type, fullPath: member.fullPath, variantProps: member.variantProps })), outsideLibraryInventory: apiMembers.filter(member => !inspected.has(`${group.libraryId}:${member.id}`)) },
      properties: { representation: propertyReads.representation, apiOrder: properties.map(property => property.original), entries: properties },
      combinations, compatibility: {
        inCatalog: observedCatalog === null ? null : observedCatalog.some(entry => entry.id === scrub(id)), passesTemplateFilters: Boolean(template),
        schemaMatches, normalizedExpectedProperties: required,
        missingProperties: required.filter(name => !properties.some(property => property.normalized === name)),
        unexpectedProperties: properties.filter(property => !property.normalized || !required.includes(property.normalized)).map(property => property.original), expectedCombinations: expected, families, reasons, preflightReasons,
        chosenFamily: seedFamily?.map(seed => seed ? {
          componentId: scalar(attempt(id, 'templateFamily.component.id', () => seed.component.id)),
          slotId: scalar(attempt(id, 'templateFamily.slot.id', () => seed.slot?.id)),
          labelIds: seed.labels.map(label => scalar(attempt(id, 'templateFamily.label.id', () => label.id))),
        } : null) ?? null,
        editing: { inLocalLibrary: group.local, connectedLibrary: !group.local && connectedIds.has(group.libraryId), effectivePermission: null, manifestRequestsContentAndLibraryWrite: writeRequested },
      },
    }
  })

  const methods = ['createShapeFromSvg', 'openPage', 'createVariantFromComponents', 'waitForLayoutUpdate', 'waitForSave'] as const
  return {
    schemaVersion: 1, pluginVersion,
    document: file ? { id: scalar(attempt('Documento', 'File.id', () => file.id)), name: scalar(attempt('Documento', 'File.name', () => file.name)), activePage: currentPage ? describePage(currentPage) : null, pages: pageBoards, pagesRepresentation: pageReads.representation } : null,
    api: {
      penpotVersion: scalar(attempt('Penpot', 'Context.version', () => penpot.version)),
      features: file ? collection('Documento', 'File.features', () => file.features).items.map(scalar) : [],
      methods: Object.fromEntries(methods.map(method => [method, attempt('Penpot', `typeof ${method}`, () => typeof penpot[method] === 'function')])),
      manifestPermissions: manifest.permissions, effectiveEditPermission: null,
    },
    libraries, connectedLibraryCollection: connected.representation, variantSets, catalog: observedCatalog, errors,
    summary: {
      pageCount: pages.length, localComponents: libraries.find(library => library.local)?.componentCount ?? null,
      connectedComponents: libraries.filter(library => !library.local).reduce((count, library) => count + library.componentCount, 0),
      setCount: variantSets.length, catalogTemplates: observedCatalog?.length ?? null, errors: errors.length, layersRead, treesTruncated,
    },
    limitations: [
      'Los permisos efectivos de edición no están expuestos por esta API. El diagnóstico solo comprueba si el conjunto pertenece al archivo local y registra los permisos solicitados.',
      'La API del plugin expone las páginas del documento actual. Las páginas de bibliotecas conectadas pueden quedar sin identificar.',
      'El orden refleja cada llamada de la API. Variants.properties puede ser un agregado sin orden de edición; variantProps se registra en el orden enumerado.',
      'No se ejecutó preflight con un nombre y SVG concretos. La compatibilidad indica los controles estructurales y los filtros reales del catálogo.',
      `Los árboles se limitan a ${layerLimit} capas y ${maxDepth} niveles; el resumen indica los recortes. Se omiten credenciales reconocibles y se limita la longitud de texto.`,
    ],
  }
}

export type DiagnosticReport = ReturnType<typeof readDiagnostics>
