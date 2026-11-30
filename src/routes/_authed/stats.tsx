// =============================================================================
// /stats — статистика задач на графиках (TanStack Charts)
// -----------------------------------------------------------------------------
// Показывает:
//   - TanStack Charts (@tanstack/charts): defineChart + марки lineY / barX / barY,
//     шкалы, легенда, тултипы, crosshair. Рендер — SVG, работает и с SSR
//   - validateSearch + loaderDeps: период (?days=30) в URL, loader перезапускается
//   - server function с mutation (демо-данные) + router.invalidate()
//
// Как устроен график в TanStack Charts ("грамматика графики"):
//   данные (массив объектов)  ->  марки (линия, столбцы...)  ->  каналы
//   (какое поле на x, какое на y, какое в цвет)  ->  шкалы (как значения
//   превращаются в пиксели/цвета)  ->  оси, легенда, тултип.
// Определение графика — обычный объект; <Chart definition={...} /> его рисует.
// =============================================================================

import { barX, barY, colorLegend, defineChart, lineY } from '@tanstack/charts'
import { crosshair } from '@tanstack/charts/crosshair'
import { Chart } from '@tanstack/charts/react'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scaleOrdinal } from '@tanstack/charts/scales/ordinal'
import { scalePoint } from '@tanstack/charts/scales/point'
import { tooltip } from '@tanstack/charts/tooltip'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { z } from 'zod'
import { Button, ConfirmDialog, Select, useToast } from '#/components/base'
import { getErrorMessage } from '#/components/ui'
import {
  clearDemoTodosFn,
  getStatsFn,
  seedDemoTodosFn,
  STATUS_ACTIVE,
  STATUS_DONE,
  statsPeriodSchema,
} from '#/server/stats.functions'

export const Route = createFileRoute('/_authed/stats')({
  // ?days=7|30|90. Роутер сам превращает "30" из URL в число (search
  // params парсятся как JSON). .default — чтобы <Link to="/stats"> работал без search
  validateSearch: z.object({
    days: statsPeriodSchema.default(30),
  }),
  loaderDeps: ({ search }) => ({ days: search.days }),
  loader: ({ deps }) => getStatsFn({ data: { days: deps.days } }),
  head: () => ({ meta: [{ title: 'Статистика — TanStack Start' }] }),
  component: StatsPage,
})

type Stats = Awaited<ReturnType<typeof getStatsFn>>

const num = new Intl.NumberFormat('ru-RU')

// Склонение: 1 задача, 2 задачи, 5 задач. Intl.PluralRules знает правила языка
const plural = new Intl.PluralRules('ru-RU')
const TASK_FORMS: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: 'задача',
  few: 'задачи',
  many: 'задач',
}
const tasks = (n: number) =>
  `${num.format(n)} ${TASK_FORMS[plural.select(n)] ?? 'задачи'}`

const PERIOD_OPTIONS = [
  { value: 7 as const, label: 'Последние 7 дней' },
  { value: 30 as const, label: 'Последние 30 дней' },
  { value: 90 as const, label: 'Последние 90 дней' },
]

function StatsPage() {
  const stats = Route.useLoaderData()
  const { days } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })

  return (
    <main className="page-wrap viz flex flex-col gap-6 px-4 py-10">
      <div>
        <p className="island-kicker mb-1">TanStack Charts</p>
        <h1 className="display-title m-0 text-4xl font-bold text-[var(--sea-ink)]">
          Статистика
        </h1>
      </div>

      {/* Один ряд фильтров НАД всеми графиками: период меняет URL -> loader -> все графики */}
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label="Период"
          items={PERIOD_OPTIONS}
          value={days}
          onValueChange={(value) => {
            if (value) navigate({ search: { days: value } })
          }}
          className="w-56"
        />
        <SeedButton />
      </div>

      <StatTiles totals={stats.totals} />

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          className="lg:col-span-2"
          title="Создано задач по дням"
          table={
            <DataTable
              head={['День', 'Создано']}
              rows={stats.createdByDay
                .filter((r) => r.count > 0)
                .map((r) => [r.day, r.count])}
            />
          }
        >
          <CreatedByDayChart rows={stats.createdByDay} />
        </ChartCard>

        <ChartCard
          title="Задачи по исполнителям"
          table={
            <DataTable
              head={['Исполнитель', STATUS_DONE, STATUS_ACTIVE]}
              rows={groupByName(stats.byAssignee)}
            />
          }
        >
          <ByAssigneeChart rows={stats.byAssignee} />
        </ChartCard>

        <ChartCard
          title="Задачи по приоритетам"
          table={
            <DataTable
              head={['Приоритет', 'Задач']}
              rows={stats.byPriority.map((r) => [r.priority, r.count])}
            />
          }
        >
          <ByPriorityChart rows={stats.byPriority} />
        </ChartCard>
      </div>
    </main>
  )
}

// =============================================================================
// Графики
// =============================================================================

// ---------- Линия: создано по дням ----------
function CreatedByDayChart({ rows }: { rows: Stats['createdByDay'] }) {
  // Определение графика пересоздаём, только когда поменялись данные.
  // Новый объект definition = сигнал TanStack Charts перестроить сцену
  const definition = useMemo(() => {
    // На 90 днях подписи под каждой точкой слипнутся — показываем ~8 штук
    const step = Math.ceil(rows.length / 8)
    const tickValues = rows.filter((_, i) => i % step === 0).map((r) => r.day)

    return defineChart({
      marks: [
        lineY(rows, {
          x: 'day', // поле объекта -> ось X
          y: 'count', // поле объекта -> ось Y
          stroke: 'var(--ts-chart-1)',
          strokeWidth: 2,
        }),
        // Вертикальная линия-курсор за мышью/клавиатурой
        crosshair({ x: true, y: false }),
      ],
      scales: {
        // point — категории (дни) через равные промежутки
        x: {
          scale: () => scalePoint<string>().padding(0.3),
          axis: { ticks: { values: tickValues } },
        },
        // linear — числа; nice округляет границы, grid — горизонтальные линии
        y: countAxis(Math.max(...rows.map((r) => r.count))),
      },
      // 'nearest-x' — тултип по ближайшему дню, даже если мышь не на точке
      focus: 'nearest-x',
      maxFocusDistance: Number.POSITIVE_INFINITY,
      tooltip: {
        use: tooltip,
        format: (point) => `${point.datum.day}: ${tasks(point.datum.count)}`,
      },
    })
  }, [rows])

  return (
    <Chart
      definition={definition}
      height={260}
      initialWidth={900}
      ariaLabel="Количество созданных задач по дням"
    />
  )
}

// ---------- Горизонтальные столбцы с накоплением: по исполнителям ----------
// Цвет закреплён за СТАТУСОМ, а не за порядком: "Выполнено" всегда синий,
// даже если после фильтра одна из серий пропадёт
const statusColor = scaleOrdinal<string, string>()
  .domain([STATUS_DONE, STATUS_ACTIVE])
  .range(['var(--ts-chart-1)', 'var(--ts-chart-2)'])

function ByAssigneeChart({ rows }: { rows: Stats['byAssignee'] }) {
  const definition = useMemo(
    () =>
      defineChart({
        marks: [
          barX(rows, {
            x: 'count',
            y: 'name',
            // color -> шкала цвета и легенда. Повторяющийся y = столбцы
            // складываются друг за другом (stack) автоматически
            color: 'status',
            radius: { end: 4 }, // скругляем только внешний конец стопки
            // обводка цветом фона = зазор 2px между сегментами
            stroke: 'var(--viz-gap)',
            strokeWidth: 2,
          }),
        ],
        scales: {
          // max по людям = сумма "выполнено" + "в работе" (длина всей стопки)
          x: countAxis(
            Math.max(
              ...groupByName(rows).map(([, d, a]) => Number(d) + Number(a)),
            ),
          ),
          y: { scale: () => scaleBand<string>().padding(0.3) },
        },
        color: { scale: statusColor, legend: colorLegend() },
        tooltip: {
          use: tooltip,
          format: (point) =>
            `${point.datum.name} · ${point.datum.status}: ${num.format(point.datum.count)}`,
        },
      }),
    [rows],
  )

  if (rows.length === 0) return <Empty />
  return (
    <Chart
      definition={definition}
      height={Math.max(180, 60 + (rows.length / 2) * 44)}
      initialWidth={520}
      ariaLabel="Выполненные и активные задачи по исполнителям"
    />
  )
}

// ---------- Вертикальные столбцы: по приоритетам ----------
function ByPriorityChart({ rows }: { rows: Stats['byPriority'] }) {
  const definition = useMemo(
    () =>
      defineChart({
        marks: [
          barY(rows, {
            x: 'priority',
            y: 'count',
            // Одна серия = один цвет. Не красим столбцы по высоте —
            // высота и так видна, цвет это бы лишь продублировал
            fill: 'var(--ts-chart-1)',
            radius: { end: 4 },
            maxThickness: 64,
          }),
        ],
        scales: {
          x: { scale: () => scaleBand<string>().padding(0.35) },
          y: countAxis(Math.max(...rows.map((r) => r.count))),
        },
        tooltip: {
          use: tooltip,
          format: (point) =>
            `${point.datum.priority}: ${tasks(point.datum.count)}`,
        },
      }),
    [rows],
  )

  return (
    <Chart
      definition={definition}
      height={240}
      initialWidth={520}
      ariaLabel="Количество задач по приоритетам"
    />
  )
}

// =============================================================================
// Плитки, карточки, таблицы
// =============================================================================

// Когда ответ — одно число, лучший "график" — само число крупно
function StatTiles({ totals }: { totals: Stats['totals'] }) {
  const donePct = totals.total
    ? Math.round((totals.done / totals.total) * 100)
    : 0
  const tiles = [
    { label: 'Создано за период', value: num.format(totals.total) },
    {
      label: 'Выполнено',
      value: `${donePct}%`,
      hint: `${num.format(totals.done)} из ${num.format(totals.total)}`,
    },
    { label: 'В работе', value: num.format(totals.active) },
    // Статус "плохо" — не только цветом: иконка + подпись
    {
      label: 'Просрочено',
      value: num.format(totals.overdue),
      warn: totals.overdue > 0,
    },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="island-shell rounded-2xl p-4">
          <p className="m-0 text-xs text-[var(--sea-ink-soft)]">
            {t.warn && (
              <span aria-hidden className="mr-1 text-[#d03b3b]">
                ▲
              </span>
            )}
            {t.label}
          </p>
          <p className="m-0 mt-1 text-3xl font-bold text-[var(--sea-ink)]">
            {t.value}
          </p>
          {t.hint && (
            <p className="m-0 text-xs text-[var(--sea-ink-soft)]">{t.hint}</p>
          )}
        </div>
      ))}
    </div>
  )
}

function ChartCard({
  title,
  table,
  className = '',
  children,
}: {
  title: string
  table: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <section
      className={`island-shell flex flex-col gap-3 rounded-2xl p-5 ${className}`}
    >
      <h2 className="m-0 text-base font-bold text-[var(--sea-ink)]">{title}</h2>
      {children}
      {/* Табличный вид: значения доступны не только через наведение мыши */}
      <details className="text-sm text-[var(--sea-ink-soft)]">
        <summary className="cursor-pointer select-none">
          Показать таблицей
        </summary>
        <div className="mt-2 max-h-64 overflow-auto">{table}</div>
      </details>
    </section>
  )
}

function DataTable({
  head,
  rows,
}: {
  head: Array<string>
  rows: Array<Array<string | number>>
}) {
  if (rows.length === 0) return <p className="m-0">Нет данных за период</p>
  return (
    <table className="w-full border-collapse text-left tabular-nums">
      <thead>
        <tr>
          {head.map((h) => (
            <th
              key={h}
              className="border-b border-[var(--line)] py-1 pr-3 font-semibold"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j} className="border-b border-[var(--line)] py-1 pr-3">
                {typeof c === 'number' ? num.format(c) : c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Ось для КОЛИЧЕСТВА задач: только целые деления (не бывает "1.5 задачи")
// и "круглый" шаг 1, 2, 5, 10, 20... Сами задаём домен [0, top] —
// настроенный экземпляр шкалы TanStack Charts не трогает
function countAxis(max: number) {
  const step =
    [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => s * 5 >= max) ?? 1000
  const top = Math.max(step, Math.ceil(max / step) * step)
  const values = Array.from({ length: top / step + 1 }, (_, i) => i * step)
  return {
    scale: scaleLinear().domain([0, top]),
    grid: true,
    axis: { ticks: { values, format: (v: number) => num.format(v) } },
  }
}

function groupByName(rows: Stats['byAssignee']) {
  const names = [...new Set(rows.map((r) => r.name))]
  return names.map((name) => [
    name,
    rows.find((r) => r.name === name && r.status === STATUS_DONE)?.count ?? 0,
    rows.find((r) => r.name === name && r.status === STATUS_ACTIVE)?.count ?? 0,
  ])
}

function Empty() {
  return (
    <p className="m-0 py-10 text-center text-sm text-[var(--sea-ink-soft)]">
      Нет задач за выбранный период
    </p>
  )
}

// Кнопка "добавить демо-данные": mutation -> invalidate -> графики обновятся
function SeedButton() {
  const router = useRouter()
  const toast = useToast()
  const [pending, setPending] = useState(false)

  async function seed() {
    setPending(true)
    try {
      const { inserted } = await seedDemoTodosFn()
      toast.add({
        title: 'Демо-данные добавлены',
        description: `${tasks(inserted)} за последние 90 дней`,
      })
      await router.invalidate()
    } catch (err) {
      toast.add({
        title: 'Ошибка',
        description: getErrorMessage(err),
        type: 'error',
      })
    } finally {
      setPending(false)
    }
  }

  async function clear() {
    const { deleted } = await clearDemoTodosFn()
    toast.add({ title: 'Демо-данные удалены', description: tasks(deleted) })
    await router.invalidate()
  }

  return (
    <>
      <Button variant="ghost" onClick={seed} disabled={pending}>
        {pending ? 'Добавляем…' : '+ 60 демо-задач'}
      </Button>
      {/* Base UI Alert Dialog — подтверждение перед удалением */}
      <ConfirmDialog
        title="Удалить все демо-задачи?"
        description="Удалятся только задачи с пометкой [демо]. Ваши задачи останутся."
        onConfirm={clear}
        trigger={<Button variant="ghost">Удалить демо</Button>}
      />
    </>
  )
}
