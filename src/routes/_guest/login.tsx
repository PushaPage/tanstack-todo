// =============================================================================
// /login — страница входа (лежит в группе _guest, см. src/routes/_guest.tsx)
// Показывает: validateSearch, вызов server function из формы, router.invalidate()
// Проверка "уже залогинен -> на /todos" теперь одна на группу — в _guest.tsx
// =============================================================================

import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { loginFn } from '#/server/auth.functions'
import { ErrorText, getErrorMessage } from '#/components/ui'
import { Button, TextField } from '#/components/base'

export const Route = createFileRoute('/_guest/login')({
  // validateSearch — описываем query-параметры (?redirect=/todos).
  // Теперь Route.useSearch() возвращает типизированный объект.
  validateSearch: z.object({
    redirect: z.string().optional(),
  }),

  component: LoginPage,
})

function LoginPage() {
  const router = useRouter()
  const search = Route.useSearch()
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setPending(true)
    setError(undefined)

    try {
      // Вызов server function выглядит как вызов обычной async-функции
      await loginFn({
        data: {
          email: String(form.get('email')),
          password: String(form.get('password')),
        },
      })
      // Сессия создана -> заставляем роутер заново выполнить все beforeLoad
      // и loader'ы, чтобы context.user обновился
      await router.invalidate()
      await router.navigate({ to: search.redirect ?? '/todos' })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <h1 className="display-title mb-5 text-3xl font-bold text-[var(--sea-ink)]">
        Вход
      </h1>
      {/* method="post": если нажать кнопку до загрузки JS (гидрации), браузер
          отправит форму сам — и с GET пароль оказался бы в URL и истории */}
      <form method="post" onSubmit={onSubmit} className="flex flex-col gap-3">
        {/* TextField = Base UI Field: подпись + поле + сообщение об ошибке */}
        <TextField
          name="email"
          type="email"
          label="Email"
          defaultValue="alice@example.com"
          required
        />
        <TextField
          name="password"
          type="password"
          label="Пароль"
          defaultValue="password"
          required
        />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={pending}>
          {pending ? 'Входим…' : 'Войти'}
        </Button>
      </form>
      <p className="mb-0 mt-4 text-sm text-[var(--sea-ink-soft)]">
        Демо-аккаунты: alice@, bob@, carol@example.com — пароль{' '}
        <code>password</code>.
        <br />
        Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
      </p>
    </>
  )
}
