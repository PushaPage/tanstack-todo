// =============================================================================
// /todos/$todoId — страница одной задачи (например /todos/3)
// -----------------------------------------------------------------------------
// Показывает:
//   - динамический параметр в имени файла: $todoId -> params.todoId
//   - params.parse — превращаем строку из URL в число
//   - notFoundComponent — если getTodoFn бросил notFound()
//   - errorComponent — если что-то упало
//   - head() с данными из loader'а — заголовок вкладки = название задачи
//   - редактирование с последующим router.invalidate()
// =============================================================================

import { createFileRoute, Link, notFound, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { deleteTodoFn, getTodoFn, listUsersFn, updateTodoFn } from '#/server/todos.functions'
import type { Priority } from '#/db/schema'
import { Avatar, ErrorText, getErrorMessage, PRIORITY_OPTIONS, PriorityBadge } from '#/components/ui'
// UI-компоненты на Base UI — см. src/components/base.tsx
import { Button, ConfirmDialog, Select, TextField, useToast } from '#/components/base'

export const Route = createFileRoute('/_authed/todos/$todoId')({
  // Параметры из URL всегда строки. parse превращает их в нужный тип,
  // и дальше params.todoId — это number
  params: {
    parse: (raw) => {
      const todoId = Number(raw.todoId)
      if (!Number.isInteger(todoId)) throw notFound()
      return { todoId }
    },
    stringify: (p) => ({ todoId: String(p.todoId) }),
  },

  loader: async ({ params }) => {
    const [todo, users] = await Promise.all([
      getTodoFn({ data: { id: params.todoId } }),
      listUsersFn(),
    ])
    return { todo, users }
  },

  // loaderData доступен в head — динамический <title>
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `${loaderData.todo.title} — Задачи` : 'Задача' }],
  }),

  notFoundComponent: () => (
    <main className="page-wrap px-4 py-12">
      <h1>Задача не найдена 🤷</h1>
      <Link to="/todos">← ко всем задачам</Link>
    </main>
  ),

  errorComponent: ({ error, reset }) => (
    <main className="page-wrap px-4 py-12">
      <h1>Что-то пошло не так</h1>
      <ErrorText>{getErrorMessage(error)}</ErrorText>
      <Button className="mt-4" onClick={reset}>
        Попробовать снова
      </Button>
    </main>
  ),

  component: TodoPage,
})

function TodoPage() {
  const { todo, users } = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  const router = useRouter()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)

  const isAuthor = todo.author.id === user.id

  async function onSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const assignee = String(form.get('assigneeId') ?? '')
    setPending(true)
    setError(undefined)
    try {
      await updateTodoFn({
        data: {
          id: todo.id,
          title: String(form.get('title')),
          description: String(form.get('description') || '') || undefined,
          priority: form.get('priority') as Priority,
          dueDate: String(form.get('dueDate') || '') || undefined,
          assigneeId: assignee ? Number(assignee) : null,
        },
      })
      await router.invalidate()
      setEditing(false)
      toast.add({ title: 'Изменения сохранены' })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  async function onDelete() {
    try {
      await deleteTodoFn({ data: { id: todo.id } })
      toast.add({ title: 'Задача удалена', description: todo.title })
      await router.navigate({ to: '/todos' })
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  return (
    <main className="page-wrap px-4 py-10">
      <Link to="/todos" className="text-sm">
        ← ко всем задачам
      </Link>

      <section className="island-shell mt-4 rounded-2xl p-6">
        {editing ? (
          <form onSubmit={onSave} className="flex flex-col gap-3">
            <TextField name="title" label="Название" defaultValue={todo.title} required />
            <TextField name="description" label="Описание" defaultValue={todo.description ?? ''} multiline rows={4} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Select name="priority" label="Приоритет" items={PRIORITY_OPTIONS} defaultValue={todo.priority} />
              <Select
                name="assigneeId"
                label="Исполнитель"
                defaultValue={todo.assignee?.id ?? null}
                items={[{ value: null, label: '— никто —' }, ...users.map((u) => ({ value: u.id, label: u.name }))]}
              />
              <TextField name="dueDate" label="Дедлайн" type="date" defaultValue={todo.dueDate ?? ''} />
            </div>
            <ErrorText>{error}</ErrorText>
            <div className="flex gap-2">
              <Button type="submit" disabled={pending}>
                Сохранить
              </Button>
              <Button variant="ghost" onClick={() => setEditing(false)}>
                Отмена
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className={`display-title m-0 text-3xl font-bold ${todo.done ? 'line-through opacity-60' : ''}`}>
                {todo.title}
              </h1>
              <PriorityBadge priority={todo.priority} />
              {todo.done && <span className="text-sm">✅ выполнено</span>}
            </div>

            <p className="whitespace-pre-wrap text-[var(--sea-ink-soft)]">
              {todo.description || 'Без описания'}
            </p>

            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-[var(--sea-ink-soft)]">Автор</dt>
              <dd className="m-0 flex items-center gap-2">
                <Avatar user={todo.author} size={22} /> {todo.author.name}
              </dd>
              <dt className="text-[var(--sea-ink-soft)]">Исполнитель</dt>
              <dd className="m-0 flex items-center gap-2">
                {todo.assignee ? (
                  <>
                    <Avatar user={todo.assignee} size={22} /> {todo.assignee.name}
                  </>
                ) : (
                  '—'
                )}
              </dd>
              <dt className="text-[var(--sea-ink-soft)]">Дедлайн</dt>
              <dd className="m-0">{todo.dueDate ?? '—'}</dd>
              <dt className="text-[var(--sea-ink-soft)]">Создана</dt>
              {/* createdAt пришёл с сервера как настоящий Date —
                  TanStack Start умеет сериализовать Date, Map, Set, BigInt и т.д. */}
              <dd className="m-0">{todo.createdAt.toLocaleString('ru-RU')}</dd>
            </dl>

            <ErrorText>{error}</ErrorText>
            {isAuthor && (
              <div className="mt-6 flex gap-2">
                <Button onClick={() => setEditing(true)}>Редактировать</Button>
                {/* Alert Dialog из Base UI вместо window.confirm() */}
                <ConfirmDialog
                  title="Удалить задачу?"
                  description="Это действие нельзя отменить."
                  onConfirm={onDelete}
                  trigger={<Button variant="ghost">Удалить</Button>}
                />
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}
