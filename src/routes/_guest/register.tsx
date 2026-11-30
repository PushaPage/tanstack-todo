// =============================================================================
// /register — регистрация
// Показывает: хук useServerFn — обёртка над server function для компонентов.
// Если server function бросит redirect(), useServerFn сам выполнит переход.
// =============================================================================

import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { registerFn } from '#/server/auth.functions'
import { ErrorText, getErrorMessage } from '#/components/ui'
import { Button, TextField } from '#/components/base'

export const Route = createFileRoute('/_guest/register')({
  // beforeLoad не нужен: редирект залогиненных делает layout _guest.tsx
  component: RegisterPage,
})

function RegisterPage() {
  const router = useRouter()
  const register = useServerFn(registerFn)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setPending(true)
    setError(undefined)

    try {
      await register({
        data: {
          name: String(form.get('name')),
          email: String(form.get('email')),
          password: String(form.get('password')),
        },
      })
      await router.invalidate()
      await router.navigate({ to: '/todos' })
    } catch (err) {
      // Сюда прилетят и ошибки zod ("Пароль — минимум 6 символов"),
      // и наши throw new Error(...) из handler'а
      setError(getErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <h1 className="display-title mb-5 text-3xl font-bold text-[var(--sea-ink)]">
        Регистрация
      </h1>
      {/* method="post": если нажать кнопку до загрузки JS (гидрации), браузер
          отправит форму сам — и с GET пароль оказался бы в URL и истории */}
      <form method="post" onSubmit={onSubmit} className="flex flex-col gap-3">
        {/* TextField = Base UI Field: подпись + поле + сообщение об ошибке */}
        <TextField name="name" label="Имя" required />
        <TextField name="email" type="email" label="Email" required />
        <TextField
          name="password"
          type="password"
          label="Пароль (мин. 6 символов)"
          required
        />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={pending}>
          {pending ? 'Создаём…' : 'Создать аккаунт'}
        </Button>
      </form>
      <p className="mb-0 mt-4 text-sm text-[var(--sea-ink-soft)]">
        Уже есть аккаунт? <Link to="/login">Войти</Link>
      </p>
    </>
  )
}
