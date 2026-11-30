// =============================================================================
// SERVER FUNCTIONS: авторизация
// -----------------------------------------------------------------------------
// createServerFn — главная фишка TanStack Start.
//
//   export const fn = createServerFn({ method: 'POST' })
//     .validator(zodSchema)      // 1. проверка входных данных (необязательно)
//     .handler(async ({ data }) => { ... })  // 2. код, который выполнится НА СЕРВЕРЕ
//
// На клиенте fn({ data: {...} }) превращается в fetch-запрос к серверу,
// а результат возвращается как обычный Promise. Типы сквозные: TypeScript
// знает и тип data, и тип ответа. Никаких ручных API-эндпоинтов писать не надо.
//
// method: 'GET'  — для чтения данных (можно кешировать)
// method: 'POST' — для изменения данных
// =============================================================================

import { createServerFn } from '@tanstack/react-start'
import bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '#/db'
import { users } from '#/db/schema'
import { createSession, destroySession, getCurrentUser } from './session'

// Кто я? Вызывается в beforeLoad корневого роута на каждой навигации.
export const getMeFn = createServerFn({ method: 'GET' }).handler(() =>
  getCurrentUser(),
)

// zod-схема: TanStack Start прогонит через неё данные ДО handler'а.
// Если данные не подходят — handler не выполнится, клиент получит ошибку.
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Имя — минимум 2 символа'),
  email: z.email('Некорректный email'),
  password: z.string().min(6, 'Пароль — минимум 6 символов'),
})

const COLORS = ['#4fb8b2', '#e0a458', '#b67fd6', '#e06c75', '#61afef', '#98c379']

export const registerFn = createServerFn({ method: 'POST' })
  .validator(registerSchema)
  .handler(async ({ data }) => {
    // data уже провалидирован и типизирован: { name, email, password }
    const email = data.email.toLowerCase()

    const exists = await db.query.users.findFirst({
      where: eq(users.email, email),
    })
    if (exists) throw new Error('Пользователь с таким email уже есть')

    const [user] = await db
      .insert(users)
      .values({
        name: data.name,
        email,
        passwordHash: await bcrypt.hash(data.password, 10),
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      })
      .returning({ id: users.id })

    await createSession(user.id) // сразу логиним
    return { ok: true }
  })

export const loginFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      email: z.string().trim().toLowerCase(),
      password: z.string(),
    }),
  )
  .handler(async ({ data }) => {
    const user = await db.query.users.findFirst({
      where: eq(users.email, data.email),
    })

    // Одинаковая ошибка для "нет пользователя" и "неверный пароль" —
    // чтобы нельзя было подбором узнать, какие email зарегистрированы
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
      throw new Error('Неверный email или пароль')
    }

    await createSession(user.id)
    return { ok: true }
  })

export const logoutFn = createServerFn({ method: 'POST' }).handler(
  async () => {
    await destroySession()
  },
)
