// =============================================================================
// /server-components — React Server Components в TanStack Start (⚠️ experimental)
// -----------------------------------------------------------------------------
// Серверная часть (сами server components) — в src/server/rsc.functions.tsx.
// Здесь — роут: loader получает RSC через server functions, а компонент
// страницы вставляет их в разметку и добавляет интерактивность через слоты.
//
// Документация: https://tanstack.com/start/latest/docs/framework/react/guide/server-components
// =============================================================================

import { createFileRoute, useRouter } from '@tanstack/react-router'
import { CompositeComponent } from '@tanstack/react-start/rsc'
import { Suspense, use, useState } from 'react'
import { Button, useToast } from '#/components/base'
import {
  getLatestTodosRsc,
  getMetricsRsc,
  getSlowReportRsc,
  getStatsRsc,
  getTeamCardRsc,
  streamTipsRsc,
} from '#/server/rsc.functions'

export const Route = createFileRoute('/(public)/server-components')({
  loader: async () => {
    // Быстрые RSC грузим параллельно и ЖДЁМ (await) — страница покажется с ними
    const [Stats, TeamCard, LatestTodos, Metrics] = await Promise.all([
      getStatsRsc(),
      getTeamCardRsc(),
      getLatestTodosRsc(),
      getMetricsRsc(),
    ])

    return {
      Stats,
      TeamCard,
      LatestTodos,
      Metrics,
      // Медленный RSC НЕ ждём: отдаём промис. Страница отрендерится сразу,
      // а этот кусок "догрузится" потоком (см. <Deferred> ниже)
      SlowReport: getSlowReportRsc(),
    }
  },
  head: () => ({ meta: [{ title: 'Server Components — TanStack Start' }] }),
  component: ServerComponentsPage,
})

function ServerComponentsPage() {
  const { Stats, TeamCard, LatestTodos, Metrics, SlowReport } = Route.useLoaderData()
  const router = useRouter()
  const toast = useToast()

  return (
    <main className="page-wrap flex flex-col gap-6 px-4 py-10">
      <header>
        <p className="island-kicker mb-1">Экспериментально</p>
        <h1 className="display-title m-0 text-4xl font-bold text-[var(--sea-ink)]">Server Components</h1>
        <p className="mt-3 text-[var(--sea-ink-soft)]">
          Сам TanStack Start стабильный (v1), но React Server Components в нём пока помечены как{' '}
          <b>experimental</b>: выключены по умолчанию, API может меняться. Включены в{' '}
          <code>vite.config.ts</code>. Остальные страницы проекта работают как раньше — RSC
          используются только там, где явно вызваны.
        </p>
      </header>

      <Explain title="SSR и Server Components — в чём разница">
        <ul className="m-0 flex flex-col gap-1 pl-5">
          <li>
            <b>Обычный компонент (SSR)</b> — HTML рендерится на сервере, но код компонента всё равно
            скачивается в браузер и «оживает» (гидрация). Так работают все остальные страницы.
          </li>
          <li>
            <b>Server Component</b> — выполняется <i>только</i> на сервере. В браузер приходит готовый
            результат, а кода компонента, запросов к БД и библиотек в бандле нет.
          </li>
          <li>
            Плата за это: в server component нет <code>useState</code>, <code>useEffect</code>,{' '}
            <code>onClick</code>. Интерактивность добавляется через <b>слоты</b> (примеры 2–4).
          </li>
        </ul>
      </Explain>

      {/* ------------------------------------------------------------------ */}
      <Example
        n={1}
        title="renderServerComponent — без слотов"
        code={`// сервер
async function ProjectStats() {
  const rows = await db.select(...)   // await прямо в компоненте!
  return <div>Задач: {rows.length}</div>
}
const getStatsRsc = createServerFn().handler(() =>
  renderServerComponent(<ProjectStats />))

// роут
loader: async () => ({ Stats: await getStatsRsc() })
// компонент
return <>{Stats}</>`}
      >
        <p>
          Компонент — <code>async</code> и сам ходит в SQLite. Использует <code>node:os</code>, которого
          в браузере нет. Результат вставляется в JSX как обычная переменная.
        </p>
        {Stats}
        <Button className="mt-3" onClick={() => router.invalidate()}>
          router.invalidate() — перерендерить RSC
        </Button>
        <p className="mt-2 text-xs">
          Время в карточке обновится: loader перезапустится и сервер пришлёт новый RSC. Так же делают
          после мутаций (создали задачу → invalidate → свежие данные).
        </p>
      </Example>

      {/* ------------------------------------------------------------------ */}
      <Example
        n={2}
        title="createCompositeComponent + children"
        code={`// сервер
createCompositeComponent((props: { children?: ReactNode }) => (
  <div>
    <ServerList />
    {props.children}     {/* дырка для клиента */}
  </div>
))
// клиент
<CompositeComponent src={TeamCard.src}>
  <Counter />            {/* живой клиентский компонент */}
</CompositeComponent>`}
      >
        <p>
          Список команды отрендерен на сервере, а в пунктирную рамку клиент вставил свой счётчик с{' '}
          <code>useState</code>. Сервер ничего не знает о содержимом children — для него это заглушка.
        </p>
        <CompositeComponent src={TeamCard.src}>
          <Counter />
        </CompositeComponent>
      </Example>

      {/* ------------------------------------------------------------------ */}
      <Example
        n={3}
        title="Render props и component props — сервер передаёт данные клиенту"
        code={`// сервер вызывает слоты со СВОИМИ данными
{props.renderActions?.({ id: t.id, title: t.title })}
<props.StatusBadge done={t.done} priority={t.priority} />

// клиент решает, ЧТО отрисовать с этими данными
<CompositeComponent
  src={LatestTodos.src}
  renderActions={({ id, title }) => <Button onClick={...}>…</Button>}
  StatusBadge={StatusBadge}
/>`}
      >
        <p>
          Названия задач и ссылки — с сервера. Бейдж статуса (component prop) и кнопка (render prop) —
          клиентские компоненты, но данные для них (<code>done</code>, <code>id</code>,{' '}
          <code>title</code>) прислал сервер. Аргументы должны быть сериализуемыми: строки, числа,
          boolean, null, объекты, массивы.
        </p>
        <CompositeComponent
          src={LatestTodos.src}
          StatusBadge={StatusBadge}
          renderActions={({ id, title }) => (
            <Button
              variant="ghost"
              onClick={() => toast.add({ title: `Задача #${id}`, description: title })}
            >
              Показать тост
            </Button>
          )}
        />
      </Example>

      {/* ------------------------------------------------------------------ */}
      <Example
        n={4}
        title="Deferred: медленный RSC не блокирует страницу"
        code={`// loader: НЕ делаем await — возвращаем промис
SlowReport: getSlowReportRsc(),

// компонент: use() + Suspense
<Suspense fallback={<Skeleton />}>
  <Deferred promise={SlowReport} />
</Suspense>
function Deferred({ promise }) { return <>{use(promise)}</> }`}
      >
        <p>
          Отчёт считается 1.5 секунды. Страница уже видна, а здесь пока скелетон. Обновите страницу (F5),
          чтобы увидеть ещё раз.
        </p>
        <Suspense fallback={<Skeleton text="Медленный отчёт считается на сервере…" />}>
          <Deferred promise={SlowReport} />
        </Suspense>
      </Example>

      {/* ------------------------------------------------------------------ */}
      <Example
        n={5}
        title="Suspense внутри server component — потоковая отрисовка частей"
        code={`// сервер: каждая часть — в своём Suspense
renderServerComponent(
  <div>
    <Suspense fallback={<Skeleton />}><SlowMetric delay={500} /></Suspense>
    <Suspense fallback={<Skeleton />}><SlowMetric delay={1200} /></Suspense>
    <Suspense fallback={<Skeleton />}><SlowMetric delay={2000} /></Suspense>
  </div>)`}
      >
        <p>
          Один server component, но его части приходят по очереди (0.5 с, 1.2 с, 2 с). Всё это —
          серверный код, на клиенте только <code>{'{Metrics}'}</code>. Лучше видно после F5.
        </p>
        {Metrics}
      </Example>

      {/* ------------------------------------------------------------------ */}
      <Example
        n={6}
        title="Async generator — компоненты по одному"
        code={`// сервер
createServerFn().handler(async function* () {
  for (const tip of tips) {
    await sleep(400)
    yield await createCompositeComponent(...)
  }
})
// клиент
for await (const src of await streamTipsRsc()) {
  setItems((prev) => [...prev, src])
}`}
      >
        <p>
          Server function — это генератор (<code>function*</code>). Каждый <code>yield</code> сразу
          прилетает на клиент. Подходит для длинных списков и результатов «по мере готовности».
        </p>
        <p className="text-xs">
          ⚠️ В dev-режиме React пишет в консоль «called use() to suspend… but did not call use()».
          Это внутренности экспериментального <code>CompositeComponent</code> (он вызывает{' '}
          <code>use()</code> только пока данные не пришли), на работу не влияет.
        </p>
        <TipsStream />
      </Example>

      <Explain title="Что ещё важно знать">
        <ul className="m-0 flex flex-col gap-1 pl-5">
          <li>
            <b>Кеш:</b> RSC в loader'е кешируются роутером по пути и params, как любые данные loader'а.
            Свежесть настраивается через <code>staleTime</code>, доп. ключи — через{' '}
            <code>loaderDeps</code>.
          </li>
          <li>
            <b>Слоты непрозрачны:</b> на сервере нельзя сделать <code>React.Children.map</code> или{' '}
            <code>cloneElement</code> над children — это заглушки. Нужны данные в слоте — используйте
            render props.
          </li>
          <li>
            <b>Ошибки:</b> если RSC упал в loader'е с await, покажется <code>errorComponent</code> роута.
            Чтобы ошибка не роняла всю страницу, делайте как в примере 4 (промис) и оборачивайте в
            ErrorBoundary.
          </li>
          <li>
            <b>Сериализация:</b> используется протокол React Flight. Собственная сериализация TanStack
            Start внутри RSC пока не поддерживается.
          </li>
          <li>
            <b>Совмещение с Selective SSR:</b> <code>ssr: 'data-only'</code> — RSC грузится на сервере,
            а компонент роута рендерится только в браузере.
          </li>
        </ul>
      </Explain>
    </main>
  )
}

// -----------------------------------------------------------------------------
// Клиентские компоненты (обычные, "живые") — их подставляем в слоты
// -----------------------------------------------------------------------------

function Counter() {
  const [n, setN] = useState(0)
  return (
    <div className="flex items-center gap-3">
      <span>
        Клиентский счётчик: <b>{n}</b>
      </span>
      <Button onClick={() => setN((x) => x + 1)}>+1</Button>
    </div>
  )
}

function StatusBadge({ done, priority }: { done: boolean; priority: string }) {
  return (
    <span className="rounded-full bg-[rgba(79,184,178,0.15)] px-2 py-0.5 text-xs">
      {done ? '✅ готово' : '⏳ в работе'} · {priority}
    </span>
  )
}

// use(promise) "разворачивает" промис; пока он не готов — показывается fallback Suspense
function Deferred({ promise }: { promise: Promise<React.ReactNode> }) {
  return <>{use(promise)}</>
}

function Skeleton({ text }: { text: string }) {
  return <div className="animate-pulse rounded-2xl bg-[var(--line)] p-4 text-sm">{text}</div>
}

function TipsStream() {
  const [items, setItems] = useState<Array<Awaited<ReturnType<typeof streamTipsRsc>> extends AsyncIterable<infer T> ? T : never>>([])
  const [streaming, setStreaming] = useState(false)
  const toast = useToast()

  async function start() {
    setItems([])
    setStreaming(true)
    try {
      // Вызов генератора возвращает async iterable — читаем через for await
      for await (const src of await streamTipsRsc()) {
        setItems((prev) => [...prev, src])
      }
    } finally {
      setStreaming(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button onClick={start} disabled={streaming} className="self-start">
        {streaming ? 'Получаем…' : 'Загрузить советы потоком'}
      </Button>
      {items.map((src, i) => (
        <CompositeComponent
          key={i}
          src={src}
          renderActions={({ index }) => (
            <Button variant="ghost" onClick={() => toast.add({ title: `Совет #${index} понятен 👍` })}>
              Понятно
            </Button>
          )}
        />
      ))}
    </div>
  )
}

// -----------------------------------------------------------------------------
// Разметка страницы
// -----------------------------------------------------------------------------

function Explain({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="island-shell rounded-2xl p-5 text-sm text-[var(--sea-ink-soft)]">
      <h2 className="m-0 mb-3 text-lg font-bold text-[var(--sea-ink)]">{title}</h2>
      {children}
    </section>
  )
}

function Example({
  n,
  title,
  code,
  children,
}: {
  n: number
  title: string
  code: string
  children: React.ReactNode
}) {
  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <div className="text-sm text-[var(--sea-ink-soft)] [&>p]:mt-0">
        <h2 className="mt-0 mb-3 text-lg font-bold text-[var(--sea-ink)]">
          {n}. {title}
        </h2>
        {children}
      </div>
      <pre className="m-0 overflow-x-auto rounded-2xl bg-[rgba(10,20,24,0.9)] p-4 text-xs leading-relaxed text-[#d7ece6]">
        <code>{code}</code>
      </pre>
    </section>
  )
}
