// =============================================================================
// SERVER FUNCTIONS: задачи и пользователи
// -----------------------------------------------------------------------------
// Все функции здесь защищены authMiddleware: если не залогинен — ошибка,
// а если залогинен — в handler'е доступен context.user.
// =============================================================================

import { createServerFn } from '@tanstack/react-start'
import { notFound } from '@tanstack/react-router'
import { and, count, desc, eq, like, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '#/db'
import { todos, users } from '#/db/schema'
import { authMiddleware, loggingMiddleware } from './middleware'

// Общие схемы — их же используем для валидации search params в роуте
export const todoFilterSchema = z.enum(['all', 'mine', 'created'])
export const todoStatusSchema = z.enum(['all', 'active', 'done'])
export const prioritySchema = z.enum(['low', 'medium', 'high'])

// Какие поля пользователя можно отдавать на клиент (без passwordHash!)
const publicUserColumns = { id: true, name: true, color: true } as const

// Порядок сортировки по приоритету
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const

// -----------------------------------------------------------------------------
// Список задач с фильтрами
// -----------------------------------------------------------------------------
export const listTodosFn = createServerFn({ method: 'GET' })
  .middleware([loggingMiddleware, authMiddleware]) // middleware выполняются по порядку
  .validator(
    z.object({
      filter: todoFilterSchema,
      status: todoStatusSchema,
      q: z.string().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const me = context.user // <- пришло из authMiddleware

    // Собираем условия WHERE динамически
    const conditions = [
      data.filter === 'mine' ? eq(todos.assigneeId, me.id) : undefined,
      data.filter === 'created' ? eq(todos.authorId, me.id) : undefined,
      data.status === 'active' ? eq(todos.done, false) : undefined,
      data.status === 'done' ? eq(todos.done, true) : undefined,
      data.q
        ? or(
            like(todos.title, `%${data.q}%`),
            like(todos.description, `%${data.q}%`),
          )
        : undefined,
    ]

    // Relational query: сразу подтягиваем автора и исполнителя
    const rows = await db.query.todos.findMany({
      where: and(...conditions), // undefined-условия Drizzle просто игнорирует
      with: {
        author: { columns: publicUserColumns },
        assignee: { columns: publicUserColumns },
      },
      orderBy: desc(todos.createdAt),
    })

    // Невыполненные сверху, внутри — по приоритету
    return rows.sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
    )
  })

// -----------------------------------------------------------------------------
// Одна задача по id
// -----------------------------------------------------------------------------
export const getTodoFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.number().int() }))
  .handler(async ({ data }) => {
    const todo = await db.query.todos.findFirst({
      where: eq(todos.id, data.id),
      with: {
        author: { columns: publicUserColumns },
        assignee: { columns: publicUserColumns },
      },
    })

    // notFound() из роутера можно бросать прямо из server function —
    // роут покажет свой notFoundComponent
    if (!todo) throw notFound()
    return todo
  })

// -----------------------------------------------------------------------------
// Создание
// -----------------------------------------------------------------------------
const todoInputSchema = z.object({
  title: z.string().trim().min(1, 'Название не может быть пустым').max(200),
  description: z.string().trim().max(2000).optional(),
  priority: prioritySchema,
  dueDate: z.iso.date().optional(), // 'YYYY-MM-DD'
  assigneeId: z.number().int().nullable(),
})

export const createTodoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator(todoInputSchema)
  .handler(async ({ data, context }) => {
    const [todo] = await db
      .insert(todos)
      .values({
        ...data,
        description: data.description || null,
        dueDate: data.dueDate || null,
        authorId: context.user.id,
      })
      .returning()
    return todo
  })

// -----------------------------------------------------------------------------
// Редактирование — только автор
// -----------------------------------------------------------------------------
export const updateTodoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator(todoInputSchema.extend({ id: z.number().int() }))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    await assertCanEdit(id, context.user.id)

    await db
      .update(todos)
      .set({
        ...fields,
        description: fields.description || null,
        dueDate: fields.dueDate || null,
      })
      .where(eq(todos.id, id))
  })

// -----------------------------------------------------------------------------
// Отметить выполненной — может автор или исполнитель
// -----------------------------------------------------------------------------
export const toggleTodoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.number().int(), done: z.boolean() }))
  .handler(async ({ data, context }) => {
    const todo = await db.query.todos.findFirst({
      where: eq(todos.id, data.id),
    })
    if (!todo) throw new Error('Задача не найдена')

    const me = context.user.id
    if (todo.authorId !== me && todo.assigneeId !== me) {
      throw new Error('Отмечать задачу может только автор или исполнитель')
    }

    await db.update(todos).set({ done: data.done }).where(eq(todos.id, data.id))
  })

// -----------------------------------------------------------------------------
// Удаление — только автор
// -----------------------------------------------------------------------------
export const deleteTodoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.number().int() }))
  .handler(async ({ data, context }) => {
    await assertCanEdit(data.id, context.user.id)
    await db.delete(todos).where(eq(todos.id, data.id))
  })

async function assertCanEdit(todoId: number, userId: number) {
  const todo = await db.query.todos.findFirst({ where: eq(todos.id, todoId) })
  if (!todo) throw new Error('Задача не найдена')
  if (todo.authorId !== userId) {
    throw new Error('Менять и удалять задачу может только её автор')
  }
}

// -----------------------------------------------------------------------------
// Пользователи (для выпадающего списка "исполнитель" и страницы /users)
// -----------------------------------------------------------------------------
export const listUsersFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async () => {
    // Агрегация через подзапросы: сколько задач назначено и сколько выполнено
    const assigned = db
      .select({ userId: todos.assigneeId, total: count().as('total') })
      .from(todos)
      .groupBy(todos.assigneeId)
      .as('assigned')

    const completed = db
      .select({ userId: todos.assigneeId, done: count().as('done') })
      .from(todos)
      .where(eq(todos.done, true))
      .groupBy(todos.assigneeId)
      .as('completed')

    return db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        color: users.color,
        // left join даёт NULL, если задач нет — coalesce превращает его в 0.
        // sql`...` — вставка "сырого" SQL там, где не хватает API Drizzle
        total: sql<number>`coalesce(${assigned.total}, 0)`,
        done: sql<number>`coalesce(${completed.done}, 0)`,
      })
      .from(users)
      .leftJoin(assigned, eq(assigned.userId, users.id))
      .leftJoin(completed, eq(completed.userId, users.id))
      .orderBy(users.name)
  })
