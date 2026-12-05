export function colorize(svg: string, color: string): string {
  return svg.replace(/(fill|stroke)="currentColor"/g, `$1="${color}"`)
}
