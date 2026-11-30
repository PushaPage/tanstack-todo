// =============================================================================
// ПОДКЛЮЧЕНИЕ К БАЗЕ
// -----------------------------------------------------------------------------
// ВАЖНО: этот файл — только для сервера. Импортируйте его ТОЛЬКО внутри
// server functions (.handler), middleware и server routes.
// TanStack Start при сборке клиента вырезает тела .handler(...) вместе с их
// импортами, поэтому база и пароли в браузер не попадут.
// =============================================================================

import { mkdirSync } from 'node:fs'
import { createClient } from '@libsql/client'
import bcrypt from 'bcryptjs'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import * as schema from './schema'

// -----------------------------------------------------------------------------
// Куда подключаемся:
//   - локально (DATABASE_URL не задан) — файл ./data/app.db (папка в .gitignore);
//   - на Netlify — облачная база Turso: DATABASE_URL=libsql://...turso.io
//     и DATABASE_AUTH_TOKEN задаются в настройках сайта (Environment variables).
// -----------------------------------------------------------------------------
const remoteUrl = process.env.DATABASE_URL
const isLocalFile = !remoteUrl

// На Netlify файловая система только для чтения — папку создаём лишь локально
if (isLocalFile) mkdirSync('./data', { recursive: true })

const client = createClient(
  remoteUrl
    ? { url: remoteUrl, authToken: process.env.DATABASE_AUTH_TOKEN }
    : { url: 'file:./data/app.db' },
)

// Передаём schema, чтобы работал db.query.<таблица>.findMany({ with: ... })
export const db = drizzle(client, { schema })

// -----------------------------------------------------------------------------
// Подготовка базы при первом импорте модуля.
// top-level await: сервер не начнёт отвечать, пока база не готова.
//
// Миграции при старте — только для локального файла. Папки ./drizzle внутри
// Netlify Function нет, поэтому облачную базу мигрируем заранее с компьютера:
//   npm run db:migrate:remote
// Демо-данные (seed) добавляем везде: это один SELECT, если база не пустая.
// -----------------------------------------------------------------------------
await client.execute('PRAGMA foreign_keys = ON') // включаем проверку внешних ключей
if (isLocalFile) await migrate(db, { migrationsFolder: './drizzle' })
await seed()

// Наполняем пустую базу демо-данными, чтобы было с чем поиграть
async function seed() {
  const existing = await db.query.users.findFirst()
  if (existing) return

  const passwordHash = await bcrypt.hash('password', 10)

  const [alice, bob, carol] = await db
    .insert(schema.users)
    .values([
      { name: 'Алиса', email: 'alice@example.com', passwordHash, color: '#4fb8b2' },
      { name: 'Боб', email: 'bob@example.com', passwordHash, color: '#e0a458' },
      { name: 'Кэрол', email: 'carol@example.com', passwordHash, color: '#b67fd6' },
    ])
    .returning() // в SQLite/Postgres можно сразу получить вставленные строки

  await db.insert(schema.todos).values([
    {
      title: 'Разобраться с server functions',
      description: 'Посмотреть src/server/todos.functions.ts',
      priority: 'high',
      authorId: alice.id,
      assigneeId: alice.id,
    },
    {
      title: 'Подключить SQLite + Drizzle',
      priority: 'medium',
      done: true,
      authorId: alice.id,
      assigneeId: bob.id,
    },
    {
      title: 'Сверстать страницу задач',
      priority: 'low',
      dueDate: '2026-12-31',
      authorId: bob.id,
      assigneeId: carol.id,
    },
    {
      title: 'Проверить REST API /api/todos',
      description: 'Открыть в браузере http://localhost:3000/api/todos',
      priority: 'medium',
      authorId: carol.id,
      assigneeId: alice.id,
    },
  ])

  console.log('[db] Добавлены демо-данные. Логин: alice@example.com / password')
}
