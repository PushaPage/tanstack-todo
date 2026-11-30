// =============================================================================
// /api/todos — классический REST API через "server routes"
// -----------------------------------------------------------------------------
// Server functions удобны для своего же фронтенда. Но если API нужен снаружи
// (мобилка, Postman, curl, другой сервис) — делаем server route.
//
// Это обычный файл в src/routes, но вместо component у него server.handlers:
// функции на каждый HTTP-метод, принимают Request и возвращают Response.
//
// Попробуйте:
//   GET  http://localhost:3000/api/todos          (в браузере, будучи залогиненным)
//   GET  http://localhost:3000/api/todos?done=true
//   curl -X POST http://localhost:3000/api/todos -H "Content-Type: application/json" \
//        -H "Cookie: sid=<значение cookie>" -d "{\"title\":\"Из curl\"}"
// =============================================================================

import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '#/db'
import { todos } from '#/db/schema'
import { getCurrentUser } from '#/server/session'

export const Route = createFileRoute('/api/todos')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await getCurrentUser() // cookie читаются из текущего запроса
        if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        // Query-параметры читаем из стандартного URL
        const done = new URL(request.url).searchParams.get('done')

        const rows = await db.query.todos.findMany({
          where: done === null ? undefined : eq(todos.done, done === 'true'),
          columns: { id: true, title: true, done: true, priority: true, dueDate: true },
        })
        return Response.json(rows)
      },

      POST: async ({ request }) => {
        const user = await getCurrentUser()
        if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        // Здесь валидацию делаем вручную — у server routes нет .validator()
        const parsed = z
          .object({ title: z.string().min(1), priority: z.enum(['low', 'medium', 'high']).optional() })
          .safeParse(await request.json().catch(() => null))

        if (!parsed.success) {
          return Response.json({ error: parsed.error.issues }, { status: 400 })
        }

        const [todo] = await db
          .insert(todos)
          .values({ ...parsed.data, authorId: user.id, assigneeId: user.id })
          .returning()

        return Response.json(todo, { status: 201 })
      },
    },
  },
})
