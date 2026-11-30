// =============================================================================
// _authed — "pathless layout route" (роут без своего URL)
// -----------------------------------------------------------------------------
// Подчёркивание в начале имени значит: в URL этот сегмент НЕ появляется.
// Файлы в папке src/routes/_authed/ становятся его детьми:
//   src/routes/_authed/todos/index.tsx  ->  /todos
//   src/routes/_authed/users.tsx        ->  /users
// Зачем: один beforeLoad защищает сразу все вложенные страницы.
// =============================================================================

import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_authed')({
  beforeLoad: ({ context, location }) => {
    if (!context.user) {
      // redirect можно "бросить" — роутер поймает и выполнит переход.
      // Запоминаем, куда хотел попасть пользователь, чтобы вернуть его после логина.
      throw redirect({ to: '/login', search: { redirect: location.href } })
    }
    // Возвращаем user уже точно не-null — дочерние роуты получат
    // context.user с типом PublicUser (без | null)
    return { user: context.user }
  },
  // Outlet — место, куда рендерится дочерний роут
  component: () => <Outlet />,
})
