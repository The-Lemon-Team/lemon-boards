# Архитектура Backend (Nest.js + Prisma + PostgreSQL)

> ⚠️ **Исходный документ.** В LemonStack runtime работает на `pg` + идемпотентном DDL,
> а Prisma-схема остаётся зеркалом документации. Актуально:
> [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md), [`prisma/schema.prisma`](./prisma/schema.prisma).

## 1. Схема базы данных (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum NoteStyle {
  MESSAGE   // Карточка-сообщение с аватаром, тегами и пином
  CLUSTER   // Воздушная карточка-облачко с акцентом на теги
  STICKY    // Компактная быстрая заметка
}

model Board {
  id          String   @id @default(cuid())
  slug        String   @unique
  title       String
  width       Int      @default(1920)
  height      Int      @default(1080)
  themeConfig Json?    // Градиент фона, сетка, декоративные зоны
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  notes       Note[]
}

model Note {
  id           String    @id @default(cuid())
  boardId      String
  board        Board     @relation(fields: [boardId], references: [id], onDelete: Cascade)

  // Позиция и слои внутри ограниченного контейнера
  x            Float
  y            Float
  zIndex       Int       @default(1)
  width        Int       @default(280)

  // Контент в стиле референса
  style        NoteStyle @default(MESSAGE)
  authorName   String    @default("Аноним")
  authorAvatar String?   // URL или emoji
  statusEmoji  String?   // Бейдж справа в шапке (✅, ✨, 💡)
  content      String    // Лёгкий Markdown (**жирный**, `код`)
  linkTitle    String?   // Капсула-ссылка внутри карточки
  linkUrl      String?
  accentColor  String    @default("lavender") // lavender | mint | peach | sky | lemon
  hasPin       Boolean   @default(true)       // Декоративная ножка-пин снизу

  tags         String[]  @default([])

  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  @@index([boardId])
  @@index([boardId, zIndex])
}
```

---

## 2. Структура модулей Nest.js

```text
src/
├── prisma/
│   ├── prisma.module.ts
│   └── prisma.service.ts
├── boards/
│   ├── boards.controller.ts   # GET /boards/:slug
│   ├── boards.service.ts
│   └── dto/create-board.dto.ts
├── notes/
│   ├── notes.controller.ts    # POST, PATCH, PATCH /position, DELETE
│   ├── notes.service.ts       # Clamping координат + расчёт max(zIndex)
│   ├── notes.gateway.ts       # (Опционально) Socket.io для live-синхронизации
│   └── dto/
│       ├── create-note.dto.ts
│       ├── update-note.dto.ts
│       └── move-note.dto.ts
└── app.module.ts
```

---

## 3. Ключевые правила бизнес-логики

1. **Clamping координат:**
   ```ts
   const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(val, max));
   const safeX = clamp(dto.x, 20, board.width - 20);
   const safeY = clamp(dto.y, 20, board.height - 20);
   ```
2. **Обновление `zIndex`:** при `bringToFront: true` вычисляется `max(zIndex)` по текущей `boardId` и устанавливается `max + 1`.
3. **Seed-данные (`prisma/seed.ts`):**
   * Создать доску со `slug: "main"`, `title: "Рабочая доска · Идеи"`, `width: 1920`, `height: 1080`.
   * Добавить 4–5 заметок:
     * `MESSAGE` с пином, аватаром, `**LT-1**` и капсулой-ссылкой.
     * `CLUSTER` с тегами `#ИИ-агенты`, `#Интерфейс`, `#Заметки`.
     * 2–3 компактные заметки в разных акцентных цветах (`mint`, `peach`, `lemon`).