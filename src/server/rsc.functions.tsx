// =============================================================================
// SERVER COMPONENTS (RSC) — серверная часть страницы /server-components
// -----------------------------------------------------------------------------
// ⚠️ Экспериментальная возможность TanStack Start. Включена в vite.config.ts:
//      tanstackStart({ rsc: { enabled: true } }) + плагин rsc() из @vitejs/plugin-rsc
//
// Чем Server Component отличается от обычного компонента с SSR:
//   - обычный компонент: рендерится на сервере в HTML, а потом ЕГО КОД
//     скачивается в браузер и "оживает" (гидрация). Код есть в бандле.
//   - server component: рендерится ТОЛЬКО на сервере. В браузер приходит
//     готовый результат (поток React Flight), а КОДА компонента в бандле НЕТ.
//     Значит, внутри можно ходить в БД, читать файлы, использовать тяжёлые
//     библиотеки — в браузер ничего из этого не попадёт.
//
// Ограничения server component:
//   - нет хуков (useState, useEffect...) и обработчиков (onClick) — он не "живой"
//   - зато может быть async и делать await прямо в теле компонента
//   - интерактивность добавляется через "слоты" (см. createCompositeComponent)
//
// Как это устроено в TanStack Start: server component создаётся ВНУТРИ
// server function (renderServerComponent / createCompositeComponent),
// а server function вызывается из loader'а роута.
// =============================================================================

import { hostname } from 'node:os'
import { Link } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { createCompositeComponent, renderServerComponent } from '@tanstack/react-start/rsc'
import { count, desc, eq } from 'drizzle-orm'
import { Suspense } from 'react'
import { db } from '#/db'
import { todos, users } from '#/db/schema'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const cardClass = 'island-shell rounded-2xl p-4 text-sm'

// =============================================================================
// 1. renderServerComponent — самый простой вариант, без слотов
// =============================================================================

// Обычная функция-компонент, но async! В клиентском React так нельзя,
// а в server component — можно: await прямо в теле.
async function ProjectStats() {
  // Прямой запрос в БД из компонента — без API, без server function "между"
  const [[{ total }], [{ done }], [{ people }]] = await Promise.all([
    db.select({ total: count() }).from(todos),
    db.select({ done: count() }).from(todos).where(eq(todos.done, true)),
    db.select({ people: count() }).from(users),
  ])

  return (
    <div className={cardClass}>
      <p className="m-0 mb-2 font-semibold text-[var(--sea-ink)]">Статистика проекта (из SQLite)</p>
      <p className="m-0">
        Задач: <b>{total}</b>, выполнено: <b>{done}</b>, пользователей: <b>{people}</b>
      </p>
      {/* node:os — модуль Node.js, в браузере его нет. Здесь он работает,
          потому что этот код никогда не выполняется в браузере */}
      <p className="m-0 mt-2 text-xs text-[var(--sea-ink-soft)]">
        Отрендерено на сервере «{hostname()}» в {new Date().toLocaleTimeString('ru-RU')} · Node {process.version}
      </p>
    </div>
  )
}

export const getStatsRsc = createServerFn({ method: 'GET' }).handler(async () => {
  // Результат — "renderable": на клиенте его просто вставляют в JSX: {Stats}
  return renderServerComponent(<ProjectStats />)
})

// =============================================================================
// 2–4. createCompositeComponent — server component со "слотами"
// -----------------------------------------------------------------------------
// Слот = дырка в серверной разметке, которую заполняет КЛИЕНТ своими
// интерактивными компонентами. Три вида слотов:
//   children        — клиент вставляет что угодно; сервер данные передать не может
//   render props     — функция: сервер вызывает её со своими данными
//   component props  — клиентский компонент: сервер рендерит его со своими props
// =============================================================================

export const getTeamCardRsc = createServerFn({ method: 'GET' }).handler(async () => {
  const team = await db.select({ id: users.id, name: users.name, color: users.color }).from(users)

  const src = await createCompositeComponent(
    // props описывают слоты. Здесь один слот — children
    (props: { children?: React.ReactNode }) => (
      <div className={cardClass}>
        <p className="m-0 mb-2 font-semibold text-[var(--sea-ink)]">Команда (серверная часть)</p>
        <ul className="m-0 mb-3 flex list-none flex-wrap gap-2 p-0">
          {team.map((u) => (
            <li key={u.id} className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-full" style={{ background: u.color }} />
              {u.name}
            </li>
          ))}
        </ul>
        {/* На сервере props.children — это заглушка-плейсхолдер.
            Что туда вставить, решит клиент в <CompositeComponent>...</CompositeComponent> */}
        <div className="rounded-xl border border-dashed border-[var(--line)] p-3">{props.children}</div>
      </div>
    ),
  )
  return { src }
})

export const getLatestTodosRsc = createServerFn({ method: 'GET' }).handler(async () => {
  const latest = await db.query.todos.findMany({
    columns: { id: true, title: true, done: true, priority: true },
    orderBy: desc(todos.createdAt),
    limit: 3,
  })

  const src = await createCompositeComponent(
    (props: {
      // Render prop: сервер ВЫЗЫВАЕТ её и передаёт данные (только сериализуемые:
      // строки, числа, boolean, null, объекты, массивы — функции и классы нельзя)
      renderActions?: (todo: { id: number; title: string }) => React.ReactNode
      // Component prop: сервер РЕНДЕРИТ этот клиентский компонент со своими props
      StatusBadge?: React.ComponentType<{ done: boolean; priority: string }>
    }) => (
      <div className={cardClass}>
        <p className="m-0 mb-2 font-semibold text-[var(--sea-ink)]">Последние задачи (серверная часть)</p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {latest.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2">
              {/* Link из TanStack Router работает и в server component:
                  на клиенте он станет обычной SPA-ссылкой */}
              <Link to="/todos/$todoId" params={{ todoId: t.id }} className="font-semibold">
                {t.title}
              </Link>
              {props.StatusBadge && <props.StatusBadge done={t.done} priority={t.priority} />}
              <span className="ml-auto">{props.renderActions?.({ id: t.id, title: t.title })}</span>
            </li>
          ))}
        </ul>
      </div>
    ),
  )
  return { src }
})

// =============================================================================
// 5. Отложенная загрузка (deferred): медленный компонент не блокирует страницу
// =============================================================================

async function SlowReport() {
  await sleep(1500) // имитируем тяжёлый запрос/расчёт
  const [{ total }] = await db.select({ total: count() }).from(todos)
  return (
    <div className={cardClass}>
      <p className="m-0 font-semibold text-[var(--sea-ink)]">Медленный отчёт готов</p>
      <p className="m-0">Считали 1.5 секунды. Всего задач: {total}</p>
    </div>
  )
}

export const getSlowReportRsc = createServerFn({ method: 'GET' }).handler(() =>
  renderServerComponent(<SlowReport />),
)

// =============================================================================
// 6. Suspense ВНУТРИ server component — части одного компонента
//    приходят потоком по мере готовности
// =============================================================================

async function SlowMetric({ label, delay, value }: { label: string; delay: number; value: () => Promise<number> }) {
  await sleep(delay)
  return (
    <div className="rounded-xl bg-[rgba(79,184,178,0.12)] p-3">
      <p className="m-0 text-xs text-[var(--sea-ink-soft)]">{label}</p>
      <p className="m-0 text-2xl font-bold text-[var(--sea-ink)]">{await value()}</p>
    </div>
  )
}

function MetricSkeleton({ label }: { label: string }) {
  return (
    <div className="animate-pulse rounded-xl bg-[var(--line)] p-3">
      <p className="m-0 text-xs text-[var(--sea-ink-soft)]">{label}</p>
      <p className="m-0 text-2xl font-bold opacity-40">…</p>
    </div>
  )
}

const countWhere = (priority: 'low' | 'medium' | 'high') => async () => {
  const [{ n }] = await db.select({ n: count() }).from(todos).where(eq(todos.priority, priority))
  return n
}

export const getMetricsRsc = createServerFn({ method: 'GET' }).handler(() =>
  renderServerComponent(
    <div className={cardClass}>
      <p className="m-0 mb-2 font-semibold text-[var(--sea-ink)]">Задачи по приоритетам</p>
      <div className="grid grid-cols-3 gap-2">
        {/* Каждая метрика в своём Suspense — появляется независимо от других */}
        <Suspense fallback={<MetricSkeleton label="Высокий" />}>
          <SlowMetric label="Высокий" delay={500} value={countWhere('high')} />
        </Suspense>
        <Suspense fallback={<MetricSkeleton label="Средний" />}>
          <SlowMetric label="Средний" delay={1200} value={countWhere('medium')} />
        </Suspense>
        <Suspense fallback={<MetricSkeleton label="Низкий" />}>
          <SlowMetric label="Низкий" delay={2000} value={countWhere('low')} />
        </Suspense>
      </div>
    </div>,
  ),
)

// =============================================================================
// 7. Async generator: server function отдаёт компоненты по одному (yield)
// =============================================================================

export const streamTipsRsc = createServerFn({ method: 'GET' }).handler(async function* () {
  const tips = [
    'Server component не попадает в клиентский бандл',
    'Внутри можно делать await и ходить в БД',
    'Хуков и onClick нет — для интерактивности есть слоты',
    'Аргументы render props должны быть сериализуемыми',
    'После мутации вызывайте router.invalidate() — RSC перезагрузится',
  ]
  for (const [i, tip] of tips.entries()) {
    await sleep(400)
    // yield — клиент получит этот компонент сразу, не дожидаясь остальных
    yield await createCompositeComponent(
      (props: { renderActions?: (data: { index: number }) => React.ReactNode }) => (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] px-3 py-2 text-sm">
          <b className="text-[var(--lagoon-deep)]">#{i + 1}</b>
          <span className="flex-1">{tip}</span>
          {props.renderActions?.({ index: i + 1 })}
        </div>
      ),
    )
  }
})
