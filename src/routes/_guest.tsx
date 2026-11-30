// =============================================================================
// _guest — pathless layout для страниц "только для гостей" (вход, регистрация)
// -----------------------------------------------------------------------------
// Как _authed, только наоборот. Подчёркивание = сегмента нет в URL:
//   src/routes/_guest/login.tsx     ->  /login
//   src/routes/_guest/register.tsx  ->  /register
//
// Аналог в Next.js: (auth)/layout.tsx. Что даёт:
//   - beforeLoad: одна проверка на все вложенные страницы
//     (раньше одинаковый redirect был скопирован в login.tsx и register.tsx)
//   - component: общая обёртка, страница рендерится на месте <Outlet />
//
// Для сравнения — папка в скобках, например (public)/: она тоже не попадает
// в URL, но это ТОЛЬКО способ разложить файлы. Своего layout и beforeLoad
// у неё быть не может.
// =============================================================================

import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_guest')({
  // Уже залогинен? Нечего тут делать — отправляем к задачам.
  // context.user пришёл из beforeLoad корневого роута (__root.tsx)
  beforeLoad: ({ context }) => {
    if (context.user) throw redirect({ to: '/todos' })
  },
  component: GuestLayout,
})

function GuestLayout() {
  return (
    <main className="page-wrap px-4 py-12">
      <section className="island-shell mx-auto max-w-md rounded-2xl p-6 sm:p-8">
        {/* Сюда рендерится login.tsx или register.tsx */}
        <Outlet />
      </section>
    </main>
  )
}
