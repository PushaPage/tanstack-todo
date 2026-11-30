// Небольшие переиспользуемые компоненты интерфейса (обычный React, ничего
// специфичного для TanStack Start здесь нет)

import type { Priority } from '#/db/schema'

export function Avatar({
  user,
  size = 28,
}: {
  user: { name: string; color: string }
  size?: number
}) {
  return (
    <span
      title={user.name}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{
        width: size,
        height: size,
        background: user.color,
        fontSize: size * 0.42,
      }}
    >
      {user.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

const PRIORITY_STYLES: Record<Priority, { label: string; className: string }> = {
  high: { label: 'Высокий', className: 'bg-red-500/15 text-red-600 dark:text-red-300' },
  medium: { label: 'Средний', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  low: { label: 'Низкий', className: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' },
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const { label, className } = PRIORITY_STYLES[priority]
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${className}`}>
      {label}
    </span>
  )
}

export const PRIORITY_OPTIONS = (Object.keys(PRIORITY_STYLES) as Array<Priority>).map(
  (value) => ({ value, label: PRIORITY_STYLES[value].label }),
)

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return (
    <p className="m-0 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">
      {children}
    </p>
  )
}

// Общие классы, чтобы не копировать длинные строки tailwind
export const inputClass =
  'w-full rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2 text-sm text-[var(--sea-ink)] outline-none focus:border-[var(--lagoon)]'

export const buttonClass =
  'cursor-pointer rounded-full border border-[rgba(50,143,151,0.3)] bg-[rgba(79,184,178,0.18)] px-4 py-2 text-sm font-semibold text-[var(--lagoon-deep)] transition hover:bg-[rgba(79,184,178,0.3)] disabled:cursor-not-allowed disabled:opacity-50'

export const ghostButtonClass =
  'cursor-pointer rounded-full border border-[var(--line)] bg-transparent px-3 py-1.5 text-sm font-semibold text-[var(--sea-ink-soft)] transition hover:text-[var(--sea-ink)] disabled:opacity-50'

// Текст ошибки из server function. Ошибки валидации zod приходят как
// JSON-массив в message — достаём из него человекочитаемые сообщения.
export function getErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  try {
    const issues = JSON.parse(message)
    if (Array.isArray(issues)) {
      return issues.map((i: { message: string }) => i.message).join('. ')
    }
  } catch {
    // не JSON — значит обычное сообщение
  }
  return message
}
