import type { LucideIcon } from 'lucide-react'

import { TabsTrigger } from '@/components/ui'
import { cn } from '@/lib/utils'

interface Props {
  value: string
  label: string
  icon: LucideIcon
  disabled?: boolean
  accent?: 'gentlePink'
}

/**
 * Tab del header del editor. Usa el mismo criterio de hover y activo que los items
 * de menú del sidebar: fondo `action-hover` y texto primario al apuntar o al estar
 * activo, arrancando en secundario. El acento `gentlePink` (Comparar) parte de
 * un tinte suave y se vuelve sólido al estar activo.
 */
export function EditorTab({ value, label, icon: Icon, disabled, accent }: Props) {
  const isGentlePink = accent === 'gentlePink'

  return (
    <TabsTrigger
      value={value}
      disabled={disabled}
      className={cn(
        'group h-7 gap-2 rounded-sm px-2.5 text-xs shadow-none transition-colors data-[state=active]:shadow-none',
        isGentlePink
          ? 'bg-gentle-pink-100 text-gentle-pink-700 hover:bg-gentle-pink-200 data-[state=active]:bg-gentle-pink-600 data-[state=active]:hover:bg-gentle-pink-600 dark:bg-gentle-pink-900/40 dark:text-gentle-pink-200 dark:hover:bg-gentle-pink-900/60 dark:data-[state=active]:bg-gentle-pink-400 dark:data-[state=active]:text-gentle-pink-950 dark:data-[state=active]:hover:bg-gentle-pink-400 data-[state=active]:text-white data-[state=active]:shadow-sm'
          : 'hover:bg-action-hover data-[state=active]:bg-action-hover data-[state=active]:text-primary',
      )}
    >
      <Icon
        size={14}
        className={cn(
          'text-secondary shrink-0 transition-colors',
          isGentlePink
            ? 'text-gentle-pink-600 group-hover:text-gentle-pink-700 dark:text-gentle-pink-300 dark:group-hover:text-gentle-pink-200 dark:group-data-[state=active]:text-gentle-pink-950 group-data-[state=active]:text-white'
            : 'group-hover:text-primary group-data-[state=active]:text-primary',
        )}
      />

      <span
        className={cn(
          'text-primary/60 transition-colors',
          isGentlePink
            ? 'text-gentle-pink-700 group-hover:text-gentle-pink-800 dark:text-gentle-pink-200 dark:group-hover:text-gentle-pink-100 dark:group-data-[state=active]:text-gentle-pink-950 group-data-[state=active]:text-white'
            : 'group-hover:text-primary group-data-[state=active]:text-primary group-data-[state=active]:font-medium',
        )}
      >
        {label}
      </span>
    </TabsTrigger>
  )
}
