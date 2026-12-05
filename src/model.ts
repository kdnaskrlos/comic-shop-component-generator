export const pluginName = 'Comic Shop — Component Generator'
export const iconSize = 24
export const maxSvgBytes = 256 * 1024

export const styles = ['Contorno', 'Sólido'] as const
export const colors = ['Negro', 'Blanco', 'Gris'] as const
export const states = ['Activo', 'Inactivo', 'Hover'] as const
export const formats = ['Móvil', 'Compacto', 'Extendido'] as const

export type IconStyle = typeof styles[number]
export type IconColor = typeof colors[number]
export type ButtonState = typeof states[number]
export type ButtonFormat = typeof formats[number]

export const palette = { Negro: '#000000', Blanco: '#ffffff', Gris: '#737373' }
export const buttonDefaults = {
  Activo: { background: '#171717', icon: 'Blanco', text: '#ffffff' },
  Inactivo: { background: '#ededed', icon: 'Gris', text: '#666666' },
  Hover: { background: '#ff9b69', icon: 'Negro', text: '#171717' },
} as const
export const buttonSizes = {
  Móvil: { width: 44, height: 44 },
  Compacto: { width: 124, height: 40 },
  Extendido: { width: 192, height: 48 },
}

export const iconVariants = styles.flatMap(style => colors.map(color => ({ style, color })))
export const buttonVariants = formats.flatMap(format => states.map(state => ({ state, format })))
export const tokenRoles = [...colors, ...states] as const
export type TokenRole = typeof tokenRoles[number]
export type TokenSelection = Partial<Record<TokenRole, string>>

export interface Draft {
  name: string
  svgs: Record<IconStyle, string>
  tokens: TokenSelection
  templateId: string
}

export interface Catalog {
  file: string
  page: string
  tokens: string[]
  templates: { id: string; label: string }[]
}

export type Request =
  | { type: 'catalog'; id: number }
  | { type: 'validate'; id: number; draft: Draft }
  | { type: 'generate'; id: number; ticket: number }

export type Reply =
  | { type: 'catalog'; id: number; catalog: Catalog }
  | { type: 'validated'; id: number; page: string }
  | { type: 'generated'; id: number }
  | { type: 'error'; id: number; message: string }

export function cleanName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ')
}

export function validateName(name: string): string {
  const cleaned = cleanName(name)
  if (!cleaned || cleaned.length > 48 || !/[\p{L}\p{N}]/u.test(cleaned) || /[/\\=,\p{Cc}\p{Cf}]/u.test(cleaned)) {
    throw new Error('Escribe un nombre de 1 a 48 caracteres, sin barras, comas ni signos de igual.')
  }
  return cleaned
}

export function key(value: string): string {
  return cleanName(value).normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
}

export function pathKey(path: string): string {
  return path.split('/').filter(part => part.trim()).map(key).join('/')
}

export function familyPath(family: 'Iconos' | 'Botones', name: string): string {
  return `Comic Shop / ${family} / ${name}`
}

export function buttonKey(format: ButtonFormat, state: ButtonState): string {
  return `${key(format)}:${key(state)}`
}
