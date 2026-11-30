import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
// Деплой на Netlify: при `vite build` собирает сервер в Netlify Function,
// а в `vite dev` эмулирует платформу Netlify локально
import netlify from '@netlify/vite-plugin-tanstack-start'
// React Server Components (экспериментально) — см. /server-components
import rsc from '@vitejs/plugin-rsc'

// Нативный драйвер SQLite нельзя "пересобирать" через Vite — он должен
// грузиться из node_modules как есть. С включёнными RSC у Vite появляется
// отдельное серверное окружение "rsc", поэтому говорим об этом обоим серверным.
const serverOnlyNative = ['@libsql/client', 'libsql']
const nativeServerEnv = {
  resolve: { external: serverOnlyNative },
  optimizeDeps: { exclude: serverOnlyNative },
}

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  environments: { ssr: nativeServerEnv, rsc: nativeServerEnv },
  plugins: [
    devtools(),
    tailwindcss(),
    // rsc.enabled — включает поддержку Server Components.
    // Обычные компоненты это НЕ меняет: они как и раньше SSR + гидрация.
    // RSC работают только там, где вызваны renderServerComponent / createCompositeComponent
    tanstackStart({ rsc: { enabled: true } }),
    rsc(), // плагин Vite, который собирает отдельное "react-server" окружение
    viteReact(),
    netlify(),
  ],
})

export default config
