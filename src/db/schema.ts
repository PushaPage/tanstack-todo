// =============================================================================
// СХЕМА БАЗЫ ДАННЫХ (Drizzle ORM + SQLite)
// -----------------------------------------------------------------------------
// Здесь описываем таблицы обычным TypeScript-кодом. Из этого описания:
//   1) drizzle-kit генерирует SQL-миграции (папка /drizzle) — `npm run db:generate`
//   2) Drizzle выводит TypeScript-типы строк (см. типы внизу файла)
// Если поменяли схему — запустите `npm run db:generate`, а миграция
// применится сама при следующем старте сервера (см. src/db/index.ts).
// =============================================================================

import { relations, sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

// ---------- Пользователи ----------
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  // Пароль НИКОГДА не храним в открытом виде — только bcrypt-хеш
  passwordHash: text('password_hash').notNull(),
  // Цвет аватарки — просто для красоты в интерфейсе
  color: text('color').notNull().default('#4fb8b2'),
  // mode: 'timestamp' — в БД лежит число (unix time), а в коде получаем Date
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

// ---------- Сессии (логин) ----------
// После входа создаём запись с случайным токеном и кладём токен в cookie.
// На каждом запросе по cookie находим сессию -> пользователя.
export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(), // случайный токен = значение cookie
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
})

// ---------- Задачи ----------
export const todos = sqliteTable('todos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  description: text('description'),
  // mode: 'boolean' — в SQLite нет bool, хранится 0/1, а в коде true/false
  done: integer('done', { mode: 'boolean' }).notNull().default(false),
  // enum работает только на уровне типов TypeScript
  priority: text('priority', { enum: ['low', 'medium', 'high'] })
    .notNull()
    .default('medium'),
  dueDate: text('due_date'), // строка 'YYYY-MM-DD' или null
  // Кто создал задачу
  authorId: integer('author_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  // Кому назначена (может быть никому)
  assigneeId: integer('assignee_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

// =============================================================================
// СВЯЗИ (relations)
// Нужны для удобных запросов вида:
//   db.query.todos.findMany({ with: { author: true, assignee: true } })
// На структуру таблиц в БД они не влияют — это только подсказка для Drizzle.
// =============================================================================

export const usersRelations = relations(users, ({ many }) => ({
  createdTodos: many(todos, { relationName: 'author' }),
  assignedTodos: many(todos, { relationName: 'assignee' }),
}))

export const todosRelations = relations(todos, ({ one }) => ({
  // У задачи две ссылки на users, поэтому даём им имена (relationName)
  author: one(users, {
    fields: [todos.authorId],
    references: [users.id],
    relationName: 'author',
  }),
  assignee: one(users, {
    fields: [todos.assigneeId],
    references: [users.id],
    relationName: 'assignee',
  }),
}))

// =============================================================================
// ТИПЫ — выводятся из схемы автоматически, руками ничего писать не надо
// =============================================================================
export type User = typeof users.$inferSelect // строка из БД
export type NewTodo = typeof todos.$inferInsert // объект для insert
export type Todo = typeof todos.$inferSelect
export type Priority = Todo['priority']

// "Публичный" пользователь — без хеша пароля. Только это отдаём на клиент!
export type PublicUser = Pick<User, 'id' | 'name' | 'email' | 'color'>
