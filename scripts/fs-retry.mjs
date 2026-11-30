// =============================================================================
// Обход EPERM при сборке на Windows (только для локальной сборки).
// -----------------------------------------------------------------------------
// @vitejs/plugin-rsc переименовывает папку dist/server/rsc сразу после записи.
// На Windows в этот момент свежие файлы часто держит антивирус или вотчер
// редактора — и fs.renameSync падает с EPERM. Делаем то же, что graceful-fs:
// повторяем rename с короткой паузой, пока папку не отпустят (до ~30 секунд).
//
// Подключается через `node --import` в скрипте `npm run build:win`.
// На Linux/macOS (в т.ч. на серверах Netlify) ничего не меняет.
// =============================================================================
import fs from 'node:fs'

if (process.platform === 'win32') {
  const originalRenameSync = fs.renameSync
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

  fs.renameSync = function renameSyncWithRetry(from, to) {
    const deadline = Date.now() + 30_000
    for (;;) {
      try {
        return originalRenameSync(from, to)
      } catch (error) {
        const retryable = error.code === 'EPERM' || error.code === 'EACCES' || error.code === 'EBUSY'
        if (!retryable || Date.now() > deadline) throw error
        sleep(100)
      }
    }
  }
}
