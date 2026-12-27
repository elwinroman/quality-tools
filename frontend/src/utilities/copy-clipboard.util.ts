/**
 * Copia el texto al portapapeles: intenta la Clipboard API y cae a un textarea
 * con `execCommand` si no está disponible o falla. Devuelve `true` si copió.
 */
export async function copyToClipboard({ text }: { text: string }): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Sin permiso o contexto no seguro: continúa con el fallback.
    }
  }

  return copyWithTextarea(text)
}

function copyWithTextarea(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const textArea = document.createElement('textarea')
  textArea.value = text
  textArea.setAttribute('readonly', '')
  textArea.style.position = 'fixed'
  textArea.style.top = '0'
  textArea.style.left = '-9999px'
  textArea.style.opacity = '0'

  // Si el foco está dentro de un Dialog (focus trap de Radix), el textarea debe
  // montarse dentro del mismo diálogo para que el foco no se expulse antes de copiar.
  const container = previousFocus?.closest('[role="dialog"]') ?? document.body
  container.appendChild(textArea)

  let copied = false
  try {
    textArea.focus()
    textArea.select()
    textArea.setSelectionRange(0, text.length)
    copied = document.execCommand('copy')
  } catch (error) {
    console.error('Error al copiar el texto: ', error)
  } finally {
    textArea.remove()
    previousFocus?.focus()
  }

  return copied
}
