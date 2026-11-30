// =============================================================================
// СЕССИИ — вспомогательные функции, работают ТОЛЬКО на сервере
// -----------------------------------------------------------------------------
// Это не server functions, а обычные функции. Их вызывают server functions,
// middleware и server routes (то есть код, который уже выполняется на сервере).
//
// getCookie / setCookie / deleteCookie из '@tanstack/react-start/server'
// читают и пишут cookie ТЕКУЩЕГО запроса — TanStack Start сам знает,
// какой запрос сейчас обрабатывается, передавать request не нужно.
// =============================================================================

import { randomBytes } from 'node:crypto'
import {
  deleteCookie,
  getCookie,
  setCookie,
} from '@tanstack/react-start/server'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { sessions, users } from '#/db/schema'
import type { PublicUser } from '#/db/schema'

const COOKIE_NAME = 'sid'
const SESSION_DAYS = 30

// Создать сессию после успешного логина/регистрации
export async function createSession(userId: number) {
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)

  await db.insert(sessions).values({ id: token, userId, expiresAt })

  setCookie(COOKIE_NAME, token, {
    httpOnly: true, // JS в браузере не сможет прочитать cookie (защита от XSS)
    sameSite: 'lax', // защита от CSRF
    path: '/',
    secure: process.env.NODE_ENV === 'production', // https только в проде
    expires: expiresAt,
  })
}

// Узнать, кто сейчас залогинен. Возвращает null, если никто.
export async function getCurrentUser(): Promise<PublicUser | null> {
  const token = getCookie(COOKIE_NAME)
  if (!token) return null

  // Обычный SQL-подобный запрос через query builder с join
  // .get() — вернуть одну строку или undefined
  const row = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      color: users.color,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, token))
    .get()

  if (!row) return null

  // Сессия протухла — удаляем её
  if (row.expiresAt < new Date()) {
    await destroySession()
    return null
  }

  const { expiresAt: _expiresAt, ...user } = row
  return user
}

// Выход: удаляем сессию из БД и cookie из браузера
export async function destroySession() {
  const token = getCookie(COOKIE_NAME)
  if (token) {
    await db.delete(sessions).where(eq(sessions.id, token))
  }
  deleteCookie(COOKIE_NAME, { path: '/' })
}
