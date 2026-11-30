// =============================================================================
// MIDDLEWARE
// -----------------------------------------------------------------------------
// Middleware — код, который выполняется ПЕРЕД server function.
// Подключается так:
//   createServerFn().middleware([authMiddleware]).handler(({ context }) => ...)
//
// Что умеет middleware:
//   - прервать выполнение (throw) — например, если пользователь не залогинен
//   - добавить данные в context — дальше они доступны в handler'е
// =============================================================================

import { createMiddleware } from '@tanstack/react-start'
import { getCurrentUser } from './session'

// Пускает дальше только залогиненных и кладёт пользователя в context.user
export const authMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next }) => {
    const user = await getCurrentUser()

    if (!user) {
      // Ошибка "долетит" до клиента: промис server function будет rejected
      throw new Error('Нужно войти в систему')
    }

    // Всё, что передали в context, получит handler (и следующие middleware)
    return next({ context: { user } })
  },
)

// Пример ещё одного middleware — просто логирует время выполнения.
// Middleware можно комбинировать: .middleware([loggingMiddleware, authMiddleware])
export const loggingMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next, serverFnMeta }) => {
    const start = Date.now()
    const result = await next()
    console.log(`[server fn] ${serverFnMeta.name} — ${Date.now() - start}мс`)
    return result
  },
)
