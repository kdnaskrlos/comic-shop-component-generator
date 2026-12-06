import { pluginName, type Draft, type Reply, type Request } from './model'
import { readDiagnostics } from './diagnostics'
import { generate, preflight, readCatalog } from './penpot-document'

let reviewed: { ticket: number; draft: Draft; pageId: string; fileId: string; iconSetId: string; buttonSetId: string } | undefined
let generating = false
const send = (message: Reply) => penpot.ui.sendMessage(message)

penpot.ui.onMessage<Request>(async message => {
  if (!message || typeof message !== 'object' || !Number.isSafeInteger(message.id)) return
  const { id, type } = message
  try {
    if (type === 'catalog') {
      send({ type: 'catalog', id, catalog: readCatalog() })
    } else if (type === 'diagnose') {
      if (generating) throw new Error('Espera a que termine la generación para ejecutar el diagnóstico.')
      send({ type: 'diagnostic', id, report: readDiagnostics() })
    } else if (type === 'validate') {
      if (generating) throw new Error('Ya hay una generación en curso.')
      reviewed = undefined
      const plan = preflight(message.draft)
      reviewed = {
        ticket: id, draft: message.draft, pageId: plan.page.id, fileId: plan.fileId,
        iconSetId: plan.iconSet.id, buttonSetId: plan.template.id,
      }
      send({ type: 'validated', id, iconSet: plan.iconSet.path, buttonSet: plan.template.path })
    } else if (type === 'generate') {
      if (generating) throw new Error('Ya hay una generación en curso.')
      const validation = reviewed
      reviewed = undefined
      if (!validation || message.ticket !== validation.ticket) throw new Error('Valida los archivos antes de generar.')
      const plan = preflight(validation.draft)
      if (plan.page.id !== validation.pageId || plan.fileId !== validation.fileId) {
        throw new Error('Cambiaste de archivo o página. Vuelve a validar para confirmar el destino.')
      }
      if (plan.iconSet.id !== validation.iconSetId || plan.template.id !== validation.buttonSetId) {
        throw new Error('Cambió un conjunto de variantes. Vuelve a validar para confirmar el destino.')
      }
      generating = true
      try {
        await generate(validation.draft, plan)
      } finally {
        generating = false
      }
      send({ type: 'generated', id })
    }
  } catch (error) {
    send({ type: 'error', id, message: error instanceof Error ? error.message : 'Penpot no pudo completar la operación.' })
  }
})

penpot.ui.open(pluginName, 'index.html', { width: 448, height: 660 })
