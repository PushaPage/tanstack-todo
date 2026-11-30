// =============================================================================
// SERVER FUNCTIONS: статистика для страницы /stats
// -----------------------------------------------------------------------------
// Сервер отдаёт уже ПОСЧИТАННЫЕ строки для графиков (по дням, по людям,
// по приоритетам). Клиенту не нужно тянуть все задачи и считать у себя —
// только нарисовать готовые цифры.
// =============================================================================

import { createServerFn } from '@tanstack/react-start'
import { gte, like } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '#/db'
import { todos, users } from '#/db/schema'
import type { Priority } from '#/db/schema'
import { authMiddleware } from './middleware'

// Допустимые периоды — их же использует validateSearch на странице
export const statsPeriodSchema = z.union([
  z.literal(7),
  z.literal(30),
  z.literal(90),
])
export type StatsPeriod = z.infer<typeof statsPeriodSchema>

export const STATUS_DONE = 'Выполнено'
export const STATUS_ACTIVE = 'В работе'
export type StatusLabel = typeof STATUS_DONE | typeof STATUS_ACTIVE

const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'Высокий',
  medium: 'Средний',
  low: 'Низкий',
}

const DAY_MS = 24 * 60 * 60 * 1000
const dayKey = (d: Date) => d.toISOString().slice(0, 10) // 'YYYY-MM-DD' (UTC)

export const getStatsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .validator(z.object({ days: statsPeriodSchema }))
  .handler(async ({ data }) => {
    // Начало периода — полночь (UTC) N-1 дней назад, чтобы сегодня тоже вошло
    const today = new Date(dayKey(new Date()))
    const since = new Date(today.getTime() - (data.days - 1) * DAY_MS)

    const [rows, people] = await Promise.all([
      db.query.todos.findMany({
        where: gte(todos.createdAt, since),
        columns: {
          done: true,
          priority: true,
          dueDate: true,
          createdAt: true,
          assigneeId: true,
        },
      }),
      db
        .select({ id: users.id, name: users.name })
        .from(users)
        .orderBy(users.name),
    ])

    // ---------- Плитки с итогами ----------
    const todayKey = dayKey(new Date())
    const done = rows.filter((t) => t.done).length
    const totals = {
      total: rows.length,
      done,
      active: rows.length - done,
      overdue: rows.filter(
        (t) => !t.done && t.dueDate !== null && t.dueDate < todayKey,
      ).length,
    }

    // ---------- Создано по дням: КАЖДЫЙ день периода, даже пустой ----------
    // (иначе линия "перепрыгнет" через дни без задач и исказит картину)
    const perDay = new Map<string, number>()
    for (const t of rows) {
      const key = dayKey(t.createdAt)
      perDay.set(key, (perDay.get(key) ?? 0) + 1)
    }
    const createdByDay = Array.from({ length: data.days }, (_, i) => {
      const date = new Date(since.getTime() + i * DAY_MS)
      const key = dayKey(date)
      return {
        day: `${key.slice(8, 10)}.${key.slice(5, 7)}`, // подпись 'ДД.ММ'
        count: perDay.get(key) ?? 0,
      }
    })

    // ---------- По исполнителям: две строки на человека (выполнено / в работе) ----------
    const names = [
      ...people.map((p) => ({ id: p.id, name: p.name })),
      { id: null, name: 'Без исполнителя' },
    ]
    const byAssignee = names
      .flatMap(({ id, name }) => {
        const mine = rows.filter((t) => t.assigneeId === id)
        const doneCount = mine.filter((t) => t.done).length
        return [
          { name, status: STATUS_DONE, count: doneCount },
          { name, status: STATUS_ACTIVE, count: mine.length - doneCount },
        ]
      })
      // людей без единой задачи за период не показываем
      .filter((row, _, all) =>
        all.some((r) => r.name === row.name && r.count > 0),
      )

    // ---------- По приоритетам: фиксированный порядок high -> low ----------
    const byPriority = (['high', 'medium', 'low'] as const).map((p) => ({
      priority: PRIORITY_LABELS[p],
      count: rows.filter((t) => t.priority === p).length,
    }))

    return { totals, createdByDay, byAssignee, byPriority }
  })

// -----------------------------------------------------------------------------
// Демо-данные: на 5 задачах графики пустые — добавим 60 случайных за 90 дней
// -----------------------------------------------------------------------------
const DEMO_TITLES = [
  'Обновить зависимости',
  'Починить вёрстку шапки',
  'Написать тесты для API',
  'Ревью pull request',
  'Настроить CI',
  'Созвон с заказчиком',
  'Оптимизировать запросы',
  'Добавить тёмную тему',
  'Перевести тексты',
  'Разобрать баг-репорты',
  'Обновить README',
  'Сделать экспорт в CSV',
]

export const seedDemoTodosFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const people = await db.select({ id: users.id }).from(users)
    const pick = <T>(list: readonly T[]) =>
      list[Math.floor(Math.random() * list.length)]
    const now = Date.now()

    const demo = Array.from({ length: 60 }, () => {
      // Больше задач в последние недели — чтобы на линии был заметен тренд
      const daysAgo = Math.floor(90 * Math.random() ** 1.6)
      const createdAt = new Date(
        now - daysAgo * DAY_MS - Math.random() * DAY_MS,
      )
      const due = new Date(
        createdAt.getTime() + (3 + Math.random() * 20) * DAY_MS,
      )
      return {
        title: `${DEMO_PREFIX} ${pick(DEMO_TITLES)}`,
        priority: pick(['low', 'medium', 'medium', 'high'] as const),
        done: Math.random() < 0.55,
        dueDate: dayKey(due),
        createdAt,
        authorId: context.user.id,
        assigneeId: Math.random() < 0.1 ? null : pick(people).id,
      }
    })

    await db.insert(todos).values(demo)
    return { inserted: demo.length }
  })

// Убрать все демо-задачи (их легко узнать по префиксу в названии)
export const DEMO_PREFIX = '[демо]'

export const clearDemoTodosFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async () => {
    const deleted = await db
      .delete(todos)
      .where(like(todos.title, `${DEMO_PREFIX}%`))
      .returning({ id: todos.id })
    return { deleted: deleted.length }
  })
