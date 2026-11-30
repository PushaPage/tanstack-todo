// =============================================================================
// /users — список пользователей со статистикой
// Показывает: простой loader + переход на /todos с заранее заданными фильтрами
// =============================================================================

import { createFileRoute, Link } from '@tanstack/react-router'
import { listUsersFn } from '#/server/todos.functions'
import { Avatar } from '#/components/ui'

export const Route = createFileRoute('/_authed/users')({
  loader: () => listUsersFn(),
  head: () => ({ meta: [{ title: 'Пользователи — TanStack Start' }] }),
  component: UsersPage,
})

function UsersPage() {
  const users = Route.useLoaderData()
  const { user: me } = Route.useRouteContext()

  return (
    <main className="page-wrap px-4 py-10">
      <h1 className="display-title mb-6 text-4xl font-bold text-[var(--sea-ink)]">Пользователи</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {users.map((u) => {
          const percent = u.total ? Math.round((u.done / u.total) * 100) : 0
          return (
            <article key={u.id} className="island-shell rounded-2xl p-4">
              <div className="flex items-center gap-3">
                <Avatar user={u} size={40} />
                <div className="min-w-0">
                  <p className="m-0 font-semibold">
                    {u.name} {u.id === me.id && <span className="text-xs">(вы)</span>}
                  </p>
                  <p className="m-0 truncate text-xs text-[var(--sea-ink-soft)]">{u.email}</p>
                </div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--line)]">
                <div className="h-full bg-[var(--lagoon)]" style={{ width: `${percent}%` }} />
              </div>
              <p className="mb-0 mt-2 text-sm text-[var(--sea-ink-soft)]">
                Выполнено {u.done} из {u.total} назначенных
              </p>
              {u.id === me.id && (
                // Ссылка сразу с search params — откроет /todos?filter=mine&status=active
                <Link to="/todos" search={{ filter: 'mine', status: 'active' }} className="text-sm">
                  Мои активные задачи →
                </Link>
              )}
            </article>
          )
        })}
      </div>
    </main>
  )
}
