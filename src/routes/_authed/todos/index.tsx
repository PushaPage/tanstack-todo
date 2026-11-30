// =============================================================================
// /todos — список задач
// -----------------------------------------------------------------------------
// Показывает:
//   - validateSearch — фильтры хранятся в URL (?filter=mine&status=active&q=...)
//     Удобно: ссылкой с фильтрами можно поделиться, работает кнопка "назад"
//   - loaderDeps — loader перезапускается, когда меняются search params
//   - loader — грузит данные ДО рендера (на сервере при первой загрузке)
//   - Promise.all — два запроса параллельно
//   - pendingComponent — что показывать, пока loader работает
//   - router.invalidate() — перезагрузить данные после изменения
//   - UI на Base UI: Select, Checkbox, Tooltip, Alert Dialog, Toast
// =============================================================================

import { createFileRoute, Link, useNavigate, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import {
  createTodoFn,
  deleteTodoFn,
  listTodosFn,
  listUsersFn,
  todoFilterSchema,
  todoStatusSchema,
  toggleTodoFn,
} from '#/server/todos.functions'
import type { Priority } from '#/db/schema'
import {
  Avatar,
  ErrorText,
  getErrorMessage,
  ghostButtonClass,
  PRIORITY_OPTIONS,
  PriorityBadge,
} from '#/components/ui'
// UI-компоненты на Base UI — см. src/components/base.tsx
import {
  Button,
  Checkbox,
  ConfirmDialog,
  Input,
  Select,
  TextField,
  Tooltip,
  useToast,
} from '#/components/base'

export const Route = createFileRoute('/_authed/todos/')({
  // .default() — если параметра нет в URL, подставится значение по умолчанию.
  // Благодаря этому <Link to="/todos"> можно писать без search.
  validateSearch: z.object({
    filter: todoFilterSchema.default('all'),
    status: todoStatusSchema.default('all'),
    q: z.string().default(''),
  }),

  // Из всех search params выбираем те, от которых зависят данные.
  // Поменялся любой из них -> loader выполнится заново.
  loaderDeps: ({ search }) => search,

  loader: async ({ deps }) => {
    // Два независимых запроса — запускаем параллельно
    const [todos, users] = await Promise.all([
      listTodosFn({ data: deps }),
      listUsersFn(),
    ])
    return { todos, users }
  },

  // Показывается, если loader думает дольше pendingMs (по умолчанию 1с)
  pendingComponent: () => <p className="page-wrap px-4 py-12">Загрузка задач…</p>,

  head: () => ({ meta: [{ title: 'Задачи — TanStack Start' }] }),

  component: TodosPage,
})

// Тип одной задачи берём прямо из возвращаемого значения loader'а —
// он выведен из server function, а та — из схемы БД. Сквозная типизация!
type TodoItem = Awaited<ReturnType<typeof Route.useLoaderData>>['todos'][number]

function TodosPage() {
  const { todos, users } = Route.useLoaderData()
  const { user } = Route.useRouteContext() // из beforeLoad роута _authed
  const search = Route.useSearch()

  const doneCount = todos.filter((t) => t.done).length

  return (
    <main className="page-wrap px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="island-kicker mb-1">Привет, {user.name}</p>
          <h1 className="display-title m-0 text-4xl font-bold text-[var(--sea-ink)]">Задачи</h1>
        </div>
        <p className="m-0 text-sm text-[var(--sea-ink-soft)]">
          Выполнено {doneCount} из {todos.length}
        </p>
      </div>

      <NewTodoForm users={users} meId={user.id} />
      <Filters />

      <ul className="m-0 mt-4 flex list-none flex-col gap-2 p-0">
        {todos.map((todo) => (
          <TodoRow key={todo.id} todo={todo} meId={user.id} />
        ))}
      </ul>

      {todos.length === 0 && (
        <p className="mt-8 text-center text-[var(--sea-ink-soft)]">
          {search.q ? `Ничего не нашлось по запросу «${search.q}»` : 'Задач нет'}
        </p>
      )}
    </main>
  )
}

// -----------------------------------------------------------------------------
// Фильтры: меняют URL, а URL перезапускает loader
// -----------------------------------------------------------------------------
const STATUS_OPTIONS = [
  { value: 'all' as const, label: 'Любые' },
  { value: 'active' as const, label: 'Активные' },
  { value: 'done' as const, label: 'Готовые' },
]

function Filters() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const [q, setQ] = useState(search.q)

  // Поиск с задержкой (debounce), чтобы не дёргать сервер на каждую букву
  useEffect(() => {
    if (q === search.q) return
    const timer = setTimeout(() => {
      // replace: true — не засорять историю браузера каждой буквой
      navigate({ search: (prev) => ({ ...prev, q }), replace: true })
    }, 300)
    return () => clearTimeout(timer)
  }, [q, search.q, navigate])

  const filterTabs = [
    { value: 'all', label: 'Все' },
    { value: 'mine', label: 'Мне назначены' },
    { value: 'created', label: 'Созданы мной' },
  ] as const

  return (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      {filterTabs.map((tab) => (
        // <Link> с search: типобезопасно, TS не даст передать несуществующий фильтр.
        // search-функцией берём текущие параметры и меняем только filter
        <Link
          key={tab.value}
          from={Route.fullPath}
          search={(prev) => ({ ...prev, filter: tab.value })}
          className={ghostButtonClass + ' no-underline'}
          style={
            search.filter === tab.value
              ? { borderColor: 'var(--lagoon)', color: 'var(--lagoon-deep)' }
              : undefined
          }
        >
          {tab.label}
        </Link>
      ))}

      {/* Управляемый Base UI Select: значение берём из URL, при выборе меняем URL.
          Тип value выводится из items ('all' | 'active' | 'done' | null —
          Base UI допускает "ничего не выбрано", поэтому null отсекаем) */}
      <Select
        items={STATUS_OPTIONS}
        value={search.status}
        onValueChange={(status) => {
          if (status) navigate({ search: (prev) => ({ ...prev, status }) })
        }}
        className="w-36"
      />

      {/* У Base UI Input есть onValueChange(value) — не нужно лезть в e.target.value */}
      <Input value={q} onValueChange={setQ} placeholder="Поиск…" className="!w-48" />
    </div>
  )
}

// -----------------------------------------------------------------------------
// Форма создания задачи
// -----------------------------------------------------------------------------
function NewTodoForm({
  users,
  meId,
}: {
  users: Array<{ id: number; name: string }>
  meId: number
}) {
  const router = useRouter()
  const toast = useToast()
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  // Смена key пересоздаёт форму с нуля — так сбрасываются и Base UI Select'ы
  const [formKey, setFormKey] = useState(0)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const assignee = String(form.get('assigneeId') ?? '')
    const title = String(form.get('title'))

    setPending(true)
    setError(undefined)
    try {
      await createTodoFn({
        data: {
          title,
          description: String(form.get('description') || '') || undefined,
          priority: form.get('priority') as Priority,
          dueDate: String(form.get('dueDate') || '') || undefined,
          assigneeId: assignee ? Number(assignee) : null,
        },
      })
      setFormKey((k) => k + 1)
      // Тост из Base UI — всплывашка в углу экрана
      toast.add({ title: 'Задача создана', description: title })
      // Данные на сервере изменились -> перезапускаем loader'ы текущей страницы
      await router.invalidate()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <form key={formKey} onSubmit={onSubmit} className="island-shell flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input name="title" placeholder="Что нужно сделать?" required />
        <Button type="submit" disabled={pending} className="shrink-0">
          {pending ? 'Добавляем…' : 'Добавить'}
        </Button>
      </div>
      <TextField name="description" placeholder="Описание (необязательно)" multiline rows={2} />
      <div className="grid gap-3 sm:grid-cols-3">
        {/* name — Base UI положит значение в скрытый input, и оно попадёт в FormData */}
        <Select name="priority" label="Приоритет" items={PRIORITY_OPTIONS} defaultValue="medium" />
        <Select
          name="assigneeId"
          label="Исполнитель"
          defaultValue={meId}
          items={[
            { value: null, label: '— никто —' },
            ...users.map((u) => ({ value: u.id, label: u.id === meId ? `${u.name} (я)` : u.name })),
          ]}
        />
        <TextField name="dueDate" type="date" label="Дедлайн" />
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  )
}

// -----------------------------------------------------------------------------
// Одна строка списка
// -----------------------------------------------------------------------------
function TodoRow({ todo, meId }: { todo: TodoItem; meId: number }) {
  const router = useRouter()
  const toast = useToast()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()

  const canToggle = todo.author.id === meId || todo.assignee?.id === meId
  const canDelete = todo.author.id === meId
  const today = new Date().toISOString().slice(0, 10)
  const overdue = !todo.done && todo.dueDate !== null && todo.dueDate < today

  // Общая обёртка: вызвать мутацию, потом перезагрузить данные
  async function run(action: () => Promise<unknown>) {
    setPending(true)
    setError(undefined)
    try {
      await action()
      await router.invalidate()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <li
      className="island-shell flex flex-col gap-1 rounded-2xl px-4 py-3"
      style={{ opacity: pending ? 0.5 : 1 }}
    >
      <div className="flex items-center gap-3">
        <Tooltip
          content={
            canToggle
              ? todo.done
                ? 'Вернуть в работу'
                : 'Отметить выполненной'
              : 'Отмечать может только автор или исполнитель'
          }
        >
          {/* span-обёртка: disabled-кнопка не ловит наведение мыши, а тултип нужен */}
          <span className="inline-flex">
            {/* Base UI Checkbox: вместо onChange(e) — onCheckedChange(checked) */}
            <Checkbox
              checked={todo.done}
              disabled={!canToggle || pending}
              onCheckedChange={(done) => run(() => toggleTodoFn({ data: { id: todo.id, done } }))}
            />
          </span>
        </Tooltip>

        {/* Ссылка с типизированным параметром: TS проверит, что todoId передан.
            Тип number — потому что в $todoId.tsx есть params.parse/stringify */}
        <Link
          to="/todos/$todoId"
          params={{ todoId: todo.id }}
          className={`min-w-0 flex-1 truncate font-semibold no-underline ${
            todo.done ? 'text-[var(--sea-ink-soft)] line-through' : 'text-[var(--sea-ink)]'
          }`}
        >
          {todo.title}
        </Link>

        <PriorityBadge priority={todo.priority} />
        {todo.dueDate && (
          <span className={`text-xs ${overdue ? 'font-bold text-red-500' : 'text-[var(--sea-ink-soft)]'}`}>
            {overdue ? 'просрочено ' : 'до '}
            {todo.dueDate}
          </span>
        )}
        {todo.assignee ? (
          <Tooltip content={`Исполнитель: ${todo.assignee.name}`}>
            <span className="inline-flex">
              <Avatar user={todo.assignee} />
            </span>
          </Tooltip>
        ) : (
          <span className="text-xs text-[var(--sea-ink-soft)]">—</span>
        )}
        {canDelete && (
          // Alert Dialog из Base UI вместо window.confirm()
          <ConfirmDialog
            title={`Удалить «${todo.title}»?`}
            description="Это действие нельзя отменить."
            onConfirm={() =>
              run(async () => {
                await deleteTodoFn({ data: { id: todo.id } })
                toast.add({ title: 'Задача удалена', description: todo.title })
              })
            }
            trigger={
              <Button variant="ghost" disabled={pending} aria-label="Удалить" className="!px-2 !py-0.5">
                ✕
              </Button>
            }
          />
        )}
      </div>
      <p className="m-0 pl-8 text-xs text-[var(--sea-ink-soft)]">
        автор: {todo.author.name}
        {todo.description ? ` · ${todo.description}` : ''}
      </p>
      <ErrorText>{error}</ErrorText>
    </li>
  )
}
