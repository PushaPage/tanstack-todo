// =============================================================================
// /examples — шпаргалка по возможностям TanStack Start
// -----------------------------------------------------------------------------
// Каждый пример — маленький и независимый. Смотрите код и сравнивайте
// с тем, что видно на странице.
// =============================================================================

import { Await, ClientOnly, createFileRoute, useRouter } from '@tanstack/react-router'
import {
  createClientOnlyFn,
  createIsomorphicFn,
  createServerFn,
  createServerOnlyFn,
} from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { Suspense, useState } from 'react'
import { z } from 'zod'
import { getErrorMessage } from '#/components/ui'
import { Button, Input } from '#/components/base'

// -----------------------------------------------------------------------------
// 1. Простейшая server function (GET). Server functions можно объявлять
//    прямо в файле роута — код handler'а всё равно уйдёт только на сервер.
// -----------------------------------------------------------------------------
const getServerInfoFn = createServerFn({ method: 'GET' }).handler(() => {
  return {
    // process и node-модули доступны — мы на сервере
    nodeVersion: process.version,
    platform: process.platform,
    // Заголовки текущего HTTP-запроса
    userAgent: getRequestHeader('user-agent') ?? 'неизвестно',
    time: new Date(), // Date приедет на клиент именно как Date
  }
})

// -----------------------------------------------------------------------------
// 2. Медленная функция — для демонстрации стриминга (deferred data)
// -----------------------------------------------------------------------------
const getSlowDataFn = createServerFn({ method: 'GET' }).handler(async () => {
  await new Promise((r) => setTimeout(r, 2000)) // имитация медленного API
  return { message: 'Эти данные пришли через 2 секунды после остальной страницы' }
})

// -----------------------------------------------------------------------------
// 3. POST с валидацией — калькулятор, считающий на сервере
// -----------------------------------------------------------------------------
const sumFn = createServerFn({ method: 'POST' })
  .validator(z.object({ a: z.number(), b: z.number() }))
  .handler(({ data }) => ({ result: data.a + data.b, computedOn: 'server' }))

// -----------------------------------------------------------------------------
// 4. Изоморфная функция: одна функция — разная реализация на сервере и клиенте
// -----------------------------------------------------------------------------
const whereAmI = createIsomorphicFn()
  .server(() => 'сервер (Node.js)')
  .client(() => 'браузер')

// -----------------------------------------------------------------------------
// 5. Функции, которые можно вызывать ТОЛЬКО в одной среде.
//    Вызов в другой — ошибка. Защита от случайной утечки секретов.
// -----------------------------------------------------------------------------
const readSecret = createServerOnlyFn(() => process.env.SECRET_KEY ?? '(SECRET_KEY не задан)')
const readLocalStorage = createClientOnlyFn(() => localStorage.getItem('theme') ?? 'не задано')

export const Route = createFileRoute('/(public)/examples')({
  loader: async () => {
    // await — ждём, данные будут в HTML сразу
    const serverInfo = await getServerInfoFn()

    // БЕЗ await — промис отдаётся как есть. Страница отрендерится сразу,
    // а эти данные "догрузятся" стримингом позже, когда промис выполнится.
    const slowData = getSlowDataFn()

    // Внутри loader'а на сервере (при SSR) можно вызвать server-only функцию.
    // При клиентской навигации loader выполняется в браузере — поэтому проверяем.
    const secretPreview = typeof window === 'undefined' ? readSecret().slice(0, 3) + '***' : 'скрыто (loader в браузере)'

    return { serverInfo, slowData, secretPreview, loaderRanOn: whereAmI() }
  },
  head: () => ({ meta: [{ title: 'Примеры — TanStack Start' }] }),
  component: ExamplesPage,
})

function ExamplesPage() {
  const { serverInfo, slowData, secretPreview, loaderRanOn } = Route.useLoaderData()
  const router = useRouter()

  return (
    <main className="page-wrap flex flex-col gap-4 px-4 py-10">
      <h1 className="display-title m-0 text-4xl font-bold text-[var(--sea-ink)]">Примеры TanStack Start</h1>

      <Card title="1. Server function + loader">
        <p>
          Node {serverInfo.nodeVersion} на {serverInfo.platform}, время сервера:{' '}
          {serverInfo.time.toLocaleTimeString('ru-RU')}
        </p>
        <p className="truncate text-xs">User-Agent: {serverInfo.userAgent}</p>
        <p>
          Loader выполнился: <b>{loaderRanOn}</b>. Обновите страницу (F5) — будет «сервер»,
          перейдите сюда по ссылке из меню — будет «браузер».
        </p>
        <Button onClick={() => router.invalidate()}>Перезапустить loader</Button>
      </Card>

      <Card title="2. Стриминг: loader вернул промис без await">
        {/* Suspense + Await: пока промис не выполнился — показываем fallback */}
        <Suspense fallback={<p>⏳ Загружаем медленные данные…</p>}>
          <Await promise={slowData}>{(data) => <p>✅ {data.message}</p>}</Await>
        </Suspense>
      </Card>

      <Card title="3. POST server function с валидацией">
        <SumForm />
      </Card>

      <Card title="4. createIsomorphicFn / createServerOnlyFn / createClientOnlyFn">
        <p>Превью секрета, прочитанного на сервере: {secretPreview}</p>
        <p>
          Компонент сейчас рендерится:{' '}
          {/* ClientOnly — рендерит детей только в браузере, на сервере — fallback.
              Нужно для всего, что зависит от window/localStorage */}
          <ClientOnly fallback={<b>на сервере…</b>}>
            <b>{whereAmI()}</b>, тема в localStorage: <b>{readLocalStorage()}</b>
          </ClientOnly>
        </p>
      </Card>

      <Card title="5. Server route (REST API)">
        <p>
          Откройте <a href="/api/todos">/api/todos</a> или{' '}
          <a href="/api/todos?done=true">/api/todos?done=true</a> (нужно быть залогиненным). Код —
          в <code>src/routes/api/todos.ts</code>.
        </p>
      </Card>
    </main>
  )
}

function SumForm() {
  const [a, setA] = useState('2')
  const [b, setB] = useState('3')
  const [result, setResult] = useState<string>()

  async function calc() {
    try {
      const res = await sumFn({ data: { a: Number(a), b: Number(b) } })
      setResult(`${res.result} (посчитано: ${res.computedOn})`)
    } catch (err) {
      // Попробуйте ввести не число — zod на сервере вернёт ошибку
      setResult('Ошибка: ' + getErrorMessage(err))
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input value={a} onValueChange={setA} className="!w-24" />
      +
      <Input value={b} onValueChange={setB} className="!w-24" />
      <Button onClick={calc}>=</Button>
      {result && <b>{result}</b>}
    </div>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="island-shell rounded-2xl p-5 text-sm text-[var(--sea-ink-soft)]">
      <h2 className="mb-2 mt-0 text-base font-semibold text-[var(--sea-ink)]">{title}</h2>
      {children}
    </section>
  )
}
