// Конфиг для drizzle-kit (CLI-утилита для миграций).
// Команды:
//   npm run db:generate       — сгенерировать SQL-миграцию по изменениям в schema.ts
//   npm run db:studio         — открыть веб-интерфейс для просмотра базы
//   npm run db:migrate:remote — применить миграции к облачной базе Turso
//                               (берёт DATABASE_URL и DATABASE_AUTH_TOKEN из .env)
import { defineConfig } from 'drizzle-kit'

const remoteUrl = process.env.DATABASE_URL

export default defineConfig(
  remoteUrl
    ? {
        dialect: 'turso',
        schema: './src/db/schema.ts',
        out: './drizzle',
        dbCredentials: { url: remoteUrl, authToken: process.env.DATABASE_AUTH_TOKEN },
      }
    : {
        dialect: 'sqlite',
        schema: './src/db/schema.ts',
        out: './drizzle', // сюда складываются .sql файлы миграций
        dbCredentials: { url: 'file:./data/app.db' },
      },
)
