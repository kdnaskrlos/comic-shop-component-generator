import { pluginVersion, type Reply } from './model'
import type { DiagnosticReport } from './diagnostics'

export function setupDiagnosticPanel(embedded: boolean, requestReport: () => number) {
  const run = document.querySelector<HTMLButtonElement>('#diagnostic-run')!
  const copy = document.querySelector<HTMLButtonElement>('#diagnostic-copy')!
  const download = document.querySelector<HTMLButtonElement>('#diagnostic-download')!
  const status = document.querySelector<HTMLParagraphElement>('#diagnostic-status')!
  const summary = document.querySelector<HTMLElement>('#diagnostic-summary')!
  const textarea = document.querySelector<HTMLTextAreaElement>('#diagnostic-text')!
  let pending: number | undefined
  let timer: number | undefined
  let json = ''

  function finish(message: string) {
    window.clearTimeout(timer)
    pending = undefined
    run.disabled = !embedded
    status.textContent = message
  }

  function display(report: DiagnosticReport) {
    const totals = report.summary
    const facts = document.createElement('dl')
    for (const [label, value] of [
      ['Documento', report.document?.name ?? 'No disponible'],
      ['Página activa', report.document?.activePage?.name ?? 'No disponible'],
      ['Recursos', `${totals.pageCount} páginas · ${totals.localComponents ?? '?'} componentes locales · ${totals.connectedComponents} conectados`],
      ['Detección', `${totals.setCount} conjuntos · ${totals.catalogTemplates ?? 'sin resultado'} plantillas · ${totals.errors} errores de lectura`],
    ]) {
      const term = document.createElement('dt')
      const detail = document.createElement('dd')
      term.textContent = String(label)
      detail.textContent = String(value)
      facts.append(term, detail)
    }
    const sets = document.createElement('ul')
    for (const set of report.variantSets) {
      const row = document.createElement('li')
      const accepted = set.compatibility.inCatalog
      const result = accepted === null ? 'Catálogo no disponible' : accepted ? 'Visible en el catálogo' : 'Fuera del catálogo'
      const reasons = accepted ? set.compatibility.preflightReasons : set.compatibility.reasons
      row.textContent = `${set.fullPath || set.id} · ${result}${reasons.length ? ` · ${reasons[0]}` : ''}`
      sets.append(row)
    }
    summary.replaceChildren(facts, sets)
    summary.hidden = false
    json = JSON.stringify(report, null, 2) + '\n'
    copy.hidden = download.hidden = false
    finish(totals.treesTruncated ? 'Informe preparado con árboles recortados. Consulta los límites en el JSON.' : 'Informe preparado en este panel.')
  }

  document.querySelector('#plugin-version')!.textContent = pluginVersion
  run.disabled = !embedded
  if (!embedded) status.textContent = 'Abre el plugin dentro de Penpot para leer un documento.'
  run.addEventListener('click', () => {
    if (run.disabled) return
    summary.hidden = copy.hidden = download.hidden = textarea.hidden = true
    textarea.value = json = ''
    run.disabled = true
    status.textContent = 'Leyendo páginas, componentes y variantes…'
    pending = requestReport()
    timer = window.setTimeout(() => finish('Penpot tardó en responder. Vuelve a ejecutar el diagnóstico.'), 20000)
  })
  copy.addEventListener('click', async () => {
    if (!json) return
    try {
      await navigator.clipboard.writeText(json)
      status.textContent = 'Diagnóstico copiado.'
    } catch {
      textarea.value = json
      textarea.hidden = false
      textarea.focus()
      textarea.select()
      try {
        if (document.execCommand('copy')) {
          textarea.hidden = true
          copy.focus()
          status.textContent = 'Diagnóstico copiado.'
          return
        }
      } catch { /* El texto queda seleccionado para copiar manualmente. */ }
      status.textContent = 'El navegador bloqueó la copia automática. Copia el JSON seleccionado con Ctrl+C o ⌘C.'
    }
  })
  download.addEventListener('click', () => {
    if (!json) return
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `comic-shop-diagnostico-${pluginVersion}.json`
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10000)
    status.textContent = 'Descarga solicitada. Si Penpot la bloquea, usa Copiar diagnóstico.'
  })

  return (message: Reply): boolean => {
    if (pending === undefined || message.id !== pending) return false
    if (message.type === 'diagnostic') display(message.report)
    else if (message.type === 'error') finish(message.message)
    else return false
    return true
  }
}
