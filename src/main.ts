import '@fontsource-variable/plus-jakarta-sans'
import './style.css'
import {
  buttonDefaults, colors, formats, maxSvgBytes, palette, states, styles, tokenRoles, validateName,
  type Catalog, type Draft, type IconStyle, type Reply, type Request, type TokenSelection,
} from './model'
import { colorize } from './paint'
import { prepareSvg } from './svg'

const form = document.querySelector<HTMLFormElement>('#generator')!
const inputs = document.querySelector<HTMLFieldSetElement>('#inputs')!
const nameInput = document.querySelector<HTMLInputElement>('#icon-name')!
const preview = document.querySelector<HTMLElement>('#variant-preview')!
const showIcons = document.querySelector<HTMLButtonElement>('#show-icons')!
const showButtons = document.querySelector<HTMLButtonElement>('#show-buttons')!
const status = document.querySelector<HTMLElement>('#status')!
const submit = document.querySelector<HTMLButtonElement>('#submit')!
const refresh = document.querySelector<HTMLButtonElement>('#refresh')!
const libraryStatus = document.querySelector<HTMLElement>('#library-status')!
const mapping = document.querySelector<HTMLFieldSetElement>('#mapping')!
const template = document.querySelector<HTMLSelectElement>('#template')!
const tokenFields = document.querySelector<HTMLElement>('#token-fields')!
const embedded = window.parent !== window
const files: Partial<Record<IconStyle, string>> = {}
const fileErrors = new Map<IconStyle, string>()
const loading = new Set<IconStyle>()
let tab: 'icons' | 'buttons' = 'icons'
let id = 0
let ticket: number | undefined
let pending: { id: number; type: 'validate' | 'generate' } | undefined
let catalogId = 0
let catalogTimer: number | undefined
let reviewedOutside = false

function setStatus(message: string, tone = '') {
  status.textContent = message
  status.dataset.tone = tone
}

function updateSubmit() {
  submit.disabled = !!pending || !!loading.size || reviewedOutside
  submit.toggleAttribute('data-generate', ticket !== undefined && !pending)
  submit.replaceChildren(document.createTextNode(pending?.type === 'generate' ? 'Generando…'
    : pending ? 'Validando…' : ticket !== undefined ? 'Generar variantes' : 'Validar archivos'))
  if (!pending) {
    const arrow = document.createElement('span')
    arrow.setAttribute('aria-hidden', 'true')
    arrow.textContent = '→'
    submit.append(' ', arrow)
  }
}

function invalidate() {
  ticket = undefined
  reviewedOutside = false
  setStatus(files.Contorno && files.Sólido ? 'Valida los archivos y revisa las variantes antes de generarlas.' : 'Carga los dos SVG para validar las variantes.')
  updateSubmit()
}

function iconSample(svg: string | undefined, color: string): HTMLElement {
  if (svg) {
    const img = new Image(24, 24)
    img.alt = ''
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(colorize(svg, color))
    return img
  }
  const empty = document.createElement('span')
  empty.className = 'empty-mark'
  empty.setAttribute('aria-hidden', 'true')
  return empty
}

function renderPreview() {
  showIcons.setAttribute('aria-pressed', String(tab === 'icons'))
  showButtons.setAttribute('aria-pressed', String(tab === 'buttons'))
  const table = document.createElement('table')
  table.className = 'matrix'
  table.setAttribute('aria-label', tab === 'icons' ? 'Seis variantes de iconos' : 'Nueve variantes de botones')
  const header = table.createTHead().insertRow()
  header.insertCell()
  for (const heading of tab === 'icons' ? colors : states) {
    const cell = document.createElement('th')
    cell.scope = 'col'
    cell.textContent = heading
    header.append(cell)
  }
  const body = table.createTBody()
  for (const heading of tab === 'icons' ? styles : formats) {
    const row = body.insertRow()
    const title = document.createElement('th')
    title.scope = 'row'
    title.textContent = heading
    row.append(title)
    if (tab === 'icons') {
      for (const color of colors) {
        const swatch = document.createElement('div')
        swatch.className = 'swatch'
        swatch.dataset.color = color
        swatch.append(iconSample(files[heading as IconStyle], palette[color]))
        row.insertCell().append(swatch)
      }
    } else {
      for (const state of states) {
        const style = buttonDefaults[state]
        const swatch = document.createElement('div')
        swatch.className = 'swatch button-sample'
        swatch.style.setProperty('--sample-bg', style.background)
        swatch.style.setProperty('--sample-text', style.text)
        swatch.append(iconSample(files.Sólido, palette[style.icon]))
        if (heading !== 'Móvil') swatch.append('Acción')
        row.insertCell().append(swatch)
      }
    }
  }
  preview.replaceChildren(table)
  if (template.value || Object.keys(selectedTokens()).length) {
    const note = document.createElement('p')
    note.className = 'variant-note'
    note.textContent = 'La muestra usa el estilo inicial. Penpot aplicará los recursos seleccionados.'
    preview.append(note)
  }
}

function wireUpload(style: IconStyle, prefix: string) {
  const input = document.querySelector<HTMLInputElement>(`#${prefix}`)!
  const label = document.querySelector<HTMLElement>(`#${prefix}-label`)!
  const feedback = document.querySelector<HTMLElement>(`#${prefix}-error`)!
  const container = input.closest<HTMLElement>('.upload')!
  let change = 0
  input.addEventListener('change', async () => {
    const revision = ++change
    const file = input.files?.[0]
    delete files[style]
    input.removeAttribute('aria-invalid')
    feedback.textContent = ''
    container.removeAttribute('data-ready')
    fileErrors.delete(style)
    if (!file) {
      label.textContent = 'Cargar SVG'
      loading.delete(style)
      invalidate()
      renderPreview()
      return
    }
    label.textContent = file.name
    loading.add(style)
    invalidate()
    renderPreview()
    try {
      if (!/\.svg$/i.test(file.name) || file.size > maxSvgBytes) throw new Error('Selecciona un archivo .svg de hasta 256 KB.')
      const svg = prepareSvg(await file.text())
      if (revision !== change) return
      files[style] = svg
      container.setAttribute('data-ready', '')
    } catch (error) {
      if (revision !== change) return
      input.setAttribute('aria-invalid', 'true')
      const message = error instanceof Error ? error.message : 'No se pudo leer el SVG.'
      fileErrors.set(style, message)
      feedback.textContent = message
    } finally {
      if (revision === change) {
        loading.delete(style)
        invalidate()
        renderPreview()
      }
    }
  })
}

function selectedTokens(): TokenSelection {
  const tokens: TokenSelection = {}
  for (const role of tokenRoles) {
    const input = tokenFields.querySelector<HTMLSelectElement>(`select[data-token="${role}"]`)
    if (input?.value && !input.disabled) tokens[role] = input.value
  }
  return tokens
}

function updateTemplate() {
  for (const state of states) {
    const select = tokenFields.querySelector<HTMLSelectElement>(`select[data-token="${state}"]`)
    if (select) {
      select.disabled = !!template.value
      select.closest('label')!.hidden = !!template.value
    }
  }
}

function applyCatalog(catalog: Catalog) {
  const priorTemplate = template.value
  const priorTokens = selectedTokens()
  libraryStatus.textContent = `${catalog.file} · ${catalog.page}`
  template.replaceChildren(new Option('Estilo inicial', ''), ...catalog.templates.map(item => new Option(item.label, item.id)))
  if (catalog.templates.some(item => item.id === priorTemplate)) template.value = priorTemplate
  tokenFields.replaceChildren()
  if (catalog.tokens.length) {
    for (const role of tokenRoles) {
      const label = document.createElement('label')
      label.className = 'field'
      label.textContent = colors.some(color => color === role) ? `Icono · ${role}` : `Botón · ${role}`
      const select = document.createElement('select')
      select.dataset.token = role
      select.append(new Option('Estilo inicial', ''), ...catalog.tokens.map(token => new Option(token, token)))
      const prior = priorTokens[role]
      if (prior && catalog.tokens.includes(prior)) select.value = prior
      label.append(select)
      tokenFields.append(label)
    }
  }
  updateTemplate()
  mapping.hidden = false
  invalidate()
  renderPreview()
}

function post(message: Request) {
  window.parent.postMessage(message, '*')
}

function requestCatalog() {
  catalogId = ++id
  refresh.disabled = true
  libraryStatus.textContent = 'Buscando recursos del archivo…'
  post({ type: 'catalog', id: catalogId })
  clearTimeout(catalogTimer)
  catalogTimer = window.setTimeout(() => {
    refresh.disabled = false
    libraryStatus.textContent = 'No se pudo contactar con Penpot. Actualiza los recursos para reintentar.'
  }, 5000)
}

window.addEventListener('message', (event: MessageEvent<Reply>) => {
  if (!embedded || event.source !== window.parent || !event.data || typeof event.data !== 'object') return
  const message = event.data
  if (message.id === catalogId && (message.type === 'catalog' || message.type === 'error')) {
    clearTimeout(catalogTimer)
    refresh.disabled = false
    if (message.type === 'catalog') applyCatalog(message.catalog)
    else libraryStatus.textContent = message.message
    return
  }
  if (!pending || message.id !== pending.id) return
  if (message.type === 'validated' && pending.type === 'validate') {
    ticket = message.id
    setStatus(`Listo para crear 15 variantes en «${message.page}».`, 'success')
  } else if (message.type === 'generated' && pending.type === 'generate') {
    setStatus('Listo. Se crearon 6 variantes de iconos y 9 de botones.', 'success')
  } else if (message.type === 'error') {
    setStatus(message.message, 'error')
  } else {
    return
  }
  pending = undefined
  inputs.disabled = mapping.disabled = false
  refresh.disabled = false
  updateSubmit()
})

nameInput.addEventListener('input', () => {
  nameInput.removeAttribute('aria-invalid')
  invalidate()
})
nameInput.addEventListener('keydown', event => {
  if (event.key === 'Enter' && ticket !== undefined) event.preventDefault()
})
showIcons.addEventListener('click', () => { tab = 'icons'; renderPreview() })
showButtons.addEventListener('click', () => { tab = 'buttons'; renderPreview() })
refresh.addEventListener('click', requestCatalog)
mapping.addEventListener('change', () => {
  updateTemplate()
  invalidate()
  renderPreview()
})

form.addEventListener('submit', event => {
  event.preventDefault()
  if (pending || loading.size) return
  const requestId = ++id
  if (ticket !== undefined) {
    const validated = ticket
    ticket = undefined
    pending = { id: requestId, type: 'generate' }
    setStatus('Creando los conjuntos de variantes en el lienzo…')
    post({ type: 'generate', id: requestId, ticket: validated })
  } else {
    let name: string
    try {
      name = validateName(nameInput.value)
    } catch (error) {
      nameInput.setAttribute('aria-invalid', 'true')
      nameInput.focus()
      setStatus((error as Error).message, 'error')
      return
    }
    if (!files.Contorno || !files.Sólido) {
      const missing = !files.Contorno ? 'Contorno' : 'Sólido'
      setStatus(fileErrors.get(missing) ?? `Carga el SVG ${missing.toLowerCase()}.`, 'error')
      document.querySelector<HTMLInputElement>(missing === 'Contorno' ? '#outline' : '#solid')?.focus()
      return
    }
    if (!embedded) {
      reviewedOutside = true
      setStatus('SVG válidos. Abre el plugin en Penpot para comprobar duplicados y generar.', 'success')
      updateSubmit()
      return
    }
    const draft: Draft = {
      name, svgs: { Contorno: files.Contorno, Sólido: files.Sólido },
      tokens: selectedTokens(), templateId: template.value,
    }
    pending = { id: requestId, type: 'validate' }
    setStatus('Comprobando variantes y recursos del archivo…')
    post({ type: 'validate', id: requestId, draft })
    window.setTimeout(() => {
      if (pending?.id !== requestId) return
      pending = undefined
      inputs.disabled = mapping.disabled = refresh.disabled = false
      setStatus('Penpot no respondió a la validación. Intenta validar de nuevo.', 'error')
      updateSubmit()
    }, 5000)
  }
  inputs.disabled = mapping.disabled = refresh.disabled = true
  updateSubmit()
})

wireUpload('Contorno', 'outline')
wireUpload('Sólido', 'solid')
renderPreview()
if (embedded) {
  document.body.classList.add('embedded')
  refresh.hidden = false
  requestCatalog()
}
