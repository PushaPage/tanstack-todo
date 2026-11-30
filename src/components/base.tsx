// =============================================================================
// Компоненты на Base UI (https://base-ui.com, пакет @base-ui/react)
// -----------------------------------------------------------------------------
// Base UI — это "безголовые" (headless) компоненты: они дают поведение,
// доступность (a11y), клавиатуру и позиционирование попапов, но НЕ дают стилей.
// Стили пишем сами — здесь через Tailwind и CSS-переменные проекта (--lagoon и т.д.).
//
// Как стилизовать состояния: Base UI ставит data-атрибуты на элементы:
//   data-checked, data-disabled, data-highlighted, data-pressed, data-open,
//   data-starting-style / data-ending-style (для анимаций появления/скрытия)
// В Tailwind v4 они доступны как варианты: data-checked:bg-..., data-disabled:opacity-50
//
// Импорт — по компоненту: '@base-ui/react/select', '@base-ui/react/dialog' и т.д.
// Так в бандл попадает только то, что реально используется.
//
// С SSR в TanStack Start всё работает из коробки: попапы (Select, Dialog,
// Tooltip) рендерятся через портал только когда открыты, в браузере.
// =============================================================================

import { AlertDialog } from '@base-ui/react/alert-dialog'
import { Button as BaseButton } from '@base-ui/react/button'
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { Field } from '@base-ui/react/field'
import { Input as BaseInput } from '@base-ui/react/input'
import { Select as BaseSelect } from '@base-ui/react/select'
import { Toast } from '@base-ui/react/toast'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { useState } from 'react'

// Общий стиль "поля" — для Input, textarea и кнопки-триггера Select
const fieldClass =
  'w-full rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2 text-sm text-[var(--sea-ink)] outline-none focus:border-[var(--lagoon)] focus-visible:border-[var(--lagoon)] data-disabled:opacity-50'

// Общий стиль выпадающих панелей (Select, Tooltip, Dialog)
const popupClass =
  // Непрозрачный фон (--bg-base из темы), иначе текст страницы просвечивает сквозь попап
  'rounded-xl border border-[var(--line)] bg-[var(--bg-base)] text-[var(--sea-ink)] shadow-lg'

// -----------------------------------------------------------------------------
// Button
// -----------------------------------------------------------------------------
// Base UI Button — обычная <button>, но умеет focusableWhenDisabled и
// рендериться другим тегом через проп render (см. ниже LinkButton в Header).
const buttonVariants = {
  primary:
    'border-[rgba(50,143,151,0.3)] bg-[rgba(79,184,178,0.18)] px-4 py-2 text-[var(--lagoon-deep)] hover:bg-[rgba(79,184,178,0.3)]',
  ghost:
    'border-[var(--line)] bg-transparent px-3 py-1.5 text-[var(--sea-ink-soft)] hover:text-[var(--sea-ink)]',
  danger: 'border-red-500/30 bg-red-500/10 px-4 py-2 text-red-600 hover:bg-red-500/20 dark:text-red-300',
}

// Классы кнопки отдельно — чтобы оформить ссылку (<Link>) "под кнопку".
// Саму ссылку НЕ рендерим через Base UI Button (render={<Link/>}): он повесит
// role="button", и для скринридера ссылка перестанет быть ссылкой.
export function buttonClassName(variant: keyof typeof buttonVariants = 'primary') {
  return `inline-block cursor-pointer rounded-full border text-sm font-semibold no-underline transition data-disabled:cursor-not-allowed data-disabled:opacity-50 ${buttonVariants[variant]}`
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: BaseButton.Props & { variant?: keyof typeof buttonVariants }) {
  return <BaseButton {...props} className={`${buttonClassName(variant)} ${className}`} />
}

// -----------------------------------------------------------------------------
// Input + TextField (Field = подпись + поле + ошибка, связанные через aria)
// -----------------------------------------------------------------------------
export function Input({ className = '', ...props }: BaseInput.Props) {
  return <BaseInput {...props} className={`${fieldClass} ${className}`} />
}

// Field.Root связывает label, поле и сообщение об ошибке: клик по подписи
// фокусирует поле, скринридер читает ошибку. Field.Error показывается сам,
// когда браузерная валидация не прошла (required, type="email" и т.д.)
export function TextField({
  label,
  multiline,
  ...props
}: BaseInput.Props & { label?: string; multiline?: boolean; rows?: number }) {
  return (
    <Field.Root className="flex flex-col gap-1">
      {label && <Field.Label className="text-xs text-[var(--sea-ink-soft)]">{label}</Field.Label>}
      {multiline ? (
        // render — главный приём композиции в Base UI: поведение Input,
        // но в DOM будет <textarea>
        <Field.Control render={<textarea rows={props.rows ?? 3} />} {...props} className={fieldClass} />
      ) : (
        <Input {...props} />
      )}
      <Field.Error className="text-xs text-red-600 dark:text-red-300" match="valueMissing">
        Обязательное поле
      </Field.Error>
      <Field.Error className="text-xs text-red-600 dark:text-red-300" match="typeMismatch">
        Неверный формат
      </Field.Error>
    </Field.Root>
  )
}

// -----------------------------------------------------------------------------
// Select
// -----------------------------------------------------------------------------
// В отличие от нативного <select>, попап полностью стилизуется.
// С name={...} Base UI рендерит скрытый input — значение попадёт в FormData,
// поэтому Select работает и в обычной <form>, как нативный.
export type SelectOption<TValue> = { value: TValue; label: string }

export function Select<TValue extends string | number | null>({
  items,
  label,
  className = '',
  ...props
}: Omit<BaseSelect.Root.Props<TValue>, 'items'> & {
  items: Array<SelectOption<TValue>>
  label?: string
  className?: string
}) {
  return (
    // items нужен, чтобы <Select.Value> показывал label, а не сырое value
    <BaseSelect.Root items={items} {...props}>
      <div className={`flex flex-col gap-1 ${className}`}>
        {label && <BaseSelect.Label className="text-xs text-[var(--sea-ink-soft)]">{label}</BaseSelect.Label>}
        <BaseSelect.Trigger className={`${fieldClass} flex cursor-pointer items-center justify-between gap-2 text-left`}>
          <BaseSelect.Value />
          <BaseSelect.Icon className="text-[var(--sea-ink-soft)]">▾</BaseSelect.Icon>
        </BaseSelect.Trigger>
      </div>

      {/* Portal выносит попап в конец body — его не обрежет overflow родителя */}
      <BaseSelect.Portal>
        {/* Positioner считает координаты; --anchor-width = ширина триггера */}
        <BaseSelect.Positioner className="z-50 outline-none" sideOffset={4}>
          <BaseSelect.Popup
            className={`${popupClass} min-w-[var(--anchor-width)] origin-[var(--transform-origin)] p-1 transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0`}
          >
            <BaseSelect.List className="max-h-[var(--available-height)] overflow-y-auto">
              {items.map((item) => (
                <BaseSelect.Item
                  key={String(item.value)}
                  value={item.value}
                  className="grid cursor-pointer grid-cols-[1rem_1fr] items-center gap-2 rounded-lg py-1.5 pr-4 pl-2 text-sm outline-none select-none data-highlighted:bg-[rgba(79,184,178,0.18)]"
                >
                  <BaseSelect.ItemIndicator className="col-start-1 text-[var(--lagoon-deep)]">✓</BaseSelect.ItemIndicator>
                  <BaseSelect.ItemText className="col-start-2">{item.label}</BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  )
}

// -----------------------------------------------------------------------------
// Checkbox
// -----------------------------------------------------------------------------
// Base UI Checkbox — это <button role="checkbox">, а не <input>.
// Поэтому вместо onChange — onCheckedChange(checked: boolean)
export function Checkbox({ className = '', ...props }: BaseCheckbox.Root.Props) {
  return (
    <BaseCheckbox.Root
      {...props}
      className={`flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-strong)] p-0 text-white transition data-checked:border-[var(--lagoon)] data-checked:bg-[var(--lagoon)] data-disabled:cursor-not-allowed data-disabled:opacity-50 ${className}`}
    >
      {/* Indicator рендерится только когда отмечено */}
      <BaseCheckbox.Indicator className="text-xs leading-none font-bold">✓</BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  )
}

// -----------------------------------------------------------------------------
// Tooltip
// -----------------------------------------------------------------------------
// Нужен <TooltipProvider> выше по дереву (он в __root.tsx) — он синхронизирует
// задержки: если один тултип уже открыт, следующий появится сразу.
export const TooltipProvider = BaseTooltip.Provider

export function Tooltip({ content, children }: { content: React.ReactNode; children: React.ReactElement }) {
  return (
    <BaseTooltip.Root>
      {/* render={children} — триггером станет сам переданный элемент, без лишней обёртки */}
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner sideOffset={6} className="z-50">
          <BaseTooltip.Popup
            className={`${popupClass} px-2 py-1 text-xs transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0`}
          >
            {content}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  )
}

// -----------------------------------------------------------------------------
// ConfirmDialog — замена window.confirm() на Alert Dialog
// -----------------------------------------------------------------------------
// AlertDialog отличается от Dialog тем, что не закрывается кликом мимо:
// пользователь обязан выбрать вариант. Фокус заперт внутри, Esc = отмена.
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel = 'Удалить',
  onConfirm,
}: {
  trigger: React.ReactElement // кнопка, которая открывает диалог
  title: string
  description?: string
  confirmLabel?: string
  onConfirm: () => Promise<unknown> | void
}) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  async function confirm() {
    setPending(true)
    try {
      await onConfirm()
      setOpen(false)
    } finally {
      setPending(false)
    }
  }

  return (
    // open/onOpenChange — управляемый режим: закрываем сами после onConfirm
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger render={trigger} />
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <AlertDialog.Popup
          className={`${popupClass} fixed top-1/2 left-1/2 flex w-96 max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 p-5 transition-[scale,opacity] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0`}
        >
          <div className="flex flex-col gap-1">
            <AlertDialog.Title className="m-0 text-base font-bold">{title}</AlertDialog.Title>
            {description && (
              <AlertDialog.Description className="m-0 text-sm text-[var(--sea-ink-soft)]">
                {description}
              </AlertDialog.Description>
            )}
          </div>
          <div className="flex justify-end gap-2">
            {/* Close с render — закрывает диалог, выглядит как наша кнопка */}
            <AlertDialog.Close render={<Button variant="ghost">Отмена</Button>} />
            <Button variant="danger" disabled={pending} onClick={confirm}>
              {pending ? 'Удаляем…' : confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

// -----------------------------------------------------------------------------
// Toast — всплывающие уведомления
// -----------------------------------------------------------------------------
// <ToastProvider> оборачивает приложение (в __root.tsx), а в любом компоненте:
//   const toast = useToast()
//   toast.add({ title: 'Задача создана' })
export const useToast = Toast.useToastManager

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <Toast.Provider timeout={3000}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  )
}

function ToastList() {
  const { toasts } = Toast.useToastManager()
  return toasts.map((toast) => (
    <Toast.Root
      key={toast.id}
      toast={toast}
      className={`${popupClass} flex items-start gap-3 p-3 transition-[transform,opacity] duration-300 data-ending-style:translate-y-4 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0 ${
        toast.type === 'error' ? 'border-red-500/40' : ''
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {/* Title/Description сами берут текст из toast.add({ title, description }) */}
        <Toast.Title className="m-0 text-sm font-bold" />
        <Toast.Description className="m-0 text-sm text-[var(--sea-ink-soft)]" />
      </div>
      <Toast.Close aria-label="Закрыть" className="cursor-pointer border-0 bg-transparent p-0 text-[var(--sea-ink-soft)]">
        ✕
      </Toast.Close>
    </Toast.Root>
  ))
}
