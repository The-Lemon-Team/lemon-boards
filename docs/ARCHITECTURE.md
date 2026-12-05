# Lemon Boards — архитектура (адаптированная под LemonStack)

> Исходные документы (`code_artifact.md`, `nest_js_prisma.md`, `pastel_board_design_system.md`)
> описывали изолированный MVP. Этот документ — **актуальная спецификация** после адаптации
> к экосистеме LemonStack. Что именно изменилось и почему — см. [`ADAPTATION.md`](./ADAPTATION.md).

## 1. Концепция

Lemon Boards — ограниченная интерактивная доска (не бесконечный холст) с пастельной
стеклянной эстетикой. Пользователь кликает по свободному месту, оставляет заметку,
перетаскивает её, закрепляет важное, прикрепляет медиа и ведёт чек-листы.

Ключевые отличия от обычной заметочницы:

- **Bounded canvas** — координаты всегда внутри `board.width × board.height`.
- **Pinned notes** — отдельный флаг `is_pinned` + панель «Закреплённые» (не путать с
  декоративным пином `has_pin`).
- **Character attribution** — автор заметки — канонический персонаж Lemon Heroes,
  плюс рабочая станция `ПК-1/ПК-2/ПК-3`.
- **Media first** — фото/аудио/видео через Lemon Media Hub с быстрым плеером.
- **Quick macros** — вертикальное меню из шести макросов справа: медиа, календарь,
  todolist, идея. Верхний край прижат к верху холста, карточки растут вниз.
- **Todo progress** — чек-лист с процентом выполнения прямо на карточке.
- **Idea & Calendar types** — заметки `IDEA` (💡) и `CALENDAR` (📅 с `eventAt`).
- **Fullscreen canvas** — холст вписывается в экран без скроллов, панели — «острова».
- **Privacy + agent flag** — как в TimeLines: `PRIVATE`/`PUBLIC`, участники и
  `allowAgents` (запрет AI-агентам, MCP и токенам).
- **Lemon Seasons neurons** — каждая доска привязана к stream/feed и проецирует заметки.

## 2. Место в LemonStack

| Компонент | Роль |
| :--- | :--- |
| **lemon-boards** (этот репозиторий) | Web `:4260`, API `:3060`, MCP `:4340`, PostgreSQL `:5446` |
| `lemon-universal` `:3010` | Канонические персонажи `/api/actors`, профили, TimeLines |
| `lemon-heroes` | `@lemon/heroes-sdk`: 24 персонажа, SVG-аватары, скиллы |
| `lemon-actions` | `@lemon/seasons-neurons` (streams/feeds/notes), `@lemon/media-hub-neurons` |
| `lemon-seasons` `:3001` | Хранилище заметок/фидов; source of truth для Seasons-проекции |
| `lemon-media-hub` `:3005` | Загрузка, хранение, обработка и раздача медиа |
| `lemon-projectarium` `:3200` | Stand registry и Port Shield (порты `3060/4260/4340/5446`) |

Порты выбраны свободными и не пересекаются с занятыми `3000/3005/3010/3020/3030/3200/...`.
Управление портами — через `projectarium.json` и `lemon.config.json`.

## 3. Идентичность и доступ

Запросы несут LemonStack-заголовки (их ставит `identityInterceptor`):

| Заголовок | Значение |
| :--- | :--- |
| `x-profile-id` | ID профиля (UUID Lemon Universe или локальный) |
| `x-profile-name` | Имя профиля, **percent-encoded** (заголовки HTTP — latin1) |
| `x-profile-type` | `HUMAN` / `AGENT` / `GM` |
| `x-workstation-user` | `PC-1` / `PC-2` / `PC-3`; сервер нормализует в `ПК-1..3` |
| `x-mcp-client: true` | запрос пришёл от MCP-агента |
| `x-api-key` / `Authorization` | токенный доступ |
| `x-admin-token` | админ-обход (только если задан `ADMIN_TOKEN`) |

Правила (портированы из `timelines.privacy.ts`):

1. `PRIVATE` доска видна только владельцу и участникам. Админ/токен **не** обходит приватность.
2. `allowAgents = false` закрывает доску для MCP, агентов, токенов и админ-обхода —
   включая владельца-агента.
3. Публичная доска доступна на чтение всем, но писать может только профиль с `profileId`.
4. Роли участников: `OWNER`, `EDITOR`, `MEMBER`, `AGENT`, `VIEWER`; `canPost`, `canPin`.
5. MCP-агент не может создать доску с `allowAgents = false` (иначе потеряет доступ).

## 4. Геометрия

- Логические координаты — единицы доски (по умолчанию `1920 × 1080`).
- Хранится точка-якорь (кончик пина); карточка рисуется `translate(-50%, -100%)`.
- Сервер при создании/перемещении вызывает `clampNotePosition()` из `@lemon/boards-sdk`:
  `x ∈ [max(28, width/2), W - max(28, width/2)]`, `y ∈ [108, H - 50]`.
- Клиент считает координаты клика с учётом фактического масштаба:
  `(clientX - boardRect.left) / scale`, где `scale = fitScale × zoom`.
- Полноэкранный холст: `fitScale` вписывает доску в экран, страница не скроллится.
  Клики по «полям» вокруг доски тоже создают заметку — координаты клампятся к доске.
- Перетаскивание — собственная pointer-директива `appBoardDrag` (zoom-aware, порог 4 px,
  `bringToFront` через `zIndex = max + 1`). CDK не используется: он конфликтует с
  `transform: scale()` и границами контейнера.
- Quick composer открывается в точке клика, у краёв флипается по X/Y. Медиа-макрос
  открывает то же окно по центру с предзаполненным стилем и тегами.

## 5. Модель данных

Runtime-схема — `server/src/database/boards.schema.ts` (идемпотентный DDL при старте).
Зеркало для документации — [`prisma/schema.prisma`](../prisma/schema.prisma).

### `boards`

`id`, `slug`, `title`, `description`, `width`, `height`, `style JSONB`, `privacy`,
`allow_agents`, `owner_profile_id/name`, `default_actor_id`, `tower_element`,
`seasons_stream_slug`, `seasons_feed_slug`, `is_archived`, `is_default`, timestamps.

`style` — `BoardStyleConfig`: `preset`, `gradient[3]`, `pattern`, `accent`, `cardTint`,
`cardOpacity`, `isDark`, `decorations`.

### `board_members`

`(board_id, profile_id)` PK, `profile_name/type`, `role`, `can_post`, `can_pin`,
`added_by_profile_id`, `created_at`.

### `board_notes`

Позиция (`x`, `y`, `z_index`, `width`),
стиль (`MESSAGE|CLUSTER|STICKY|PHOTO|AUDIO|VIDEO|TODO|IDEA|CALENDAR`),
снимок персонажа (`actor_id/name/avatar/accent/title`), `workstation_user`,
автор (`author_profile_id/name`), контент, `status_emoji`, `accent_color`, `has_pin`,
`is_pinned` + `pinned_at`, `tags[]`, ссылка (`link_title/url`), `media JSONB`,
`todo_items JSONB`, `event_at` (дата события для `CALENDAR`), `seasons_note_id`,
`seasons_synced_at`.

Снимок персонажа хранится в заметке, чтобы доска рендерилась без живого Lemon Universe.

## 6. API (prefix `/api`)

| Метод | Эндпоинт | Назначение |
| :--- | :--- | :--- |
| `GET` | `/health` | DB, actors, seasons, media hub |
| `GET` | `/actors` | 24 персонажа + live-обогащение из Lemon Universe |
| `GET` | `/boards` | доступные доски (privacy-aware) |
| `POST` | `/boards` | создать доску (стиль, privacy, allowAgents) |
| `GET` | `/boards/:slug` | доска + участники + счётчики |
| `PATCH` | `/boards/:slug` | стиль/приватность/агенты/размер/feed |
| `DELETE` | `/boards/:slug` | архивировать |
| `POST` | `/boards/:slug/members` | добавить/обновить участника |
| `DELETE` | `/boards/:slug/members/:profileId` | удалить участника |
| `GET` | `/boards/:slug/notes` | фильтры `tag/actorId/style/pinned/search/workstationUser` |
| `POST` | `/boards/:slug/notes` | создать заметку (clamp + персонаж + seasons) |
| `GET` | `/boards/:slug/summary` | pinned/media/todo-сводка |
| `GET` | `/boards/:slug/seasons` | статус привязки |
| `POST` | `/boards/:slug/seasons/sync` | выгрузить все заметки в фид |
| `GET` | `/notes/:id` | заметка |
| `PATCH` | `/notes/:id` | контент/стиль/теги/медиа/todo/пин/персонаж |
| `PATCH` | `/notes/:id/position` | drag & drop (clamp, `bringToFront`) |
| `PATCH` | `/notes/:id/pin` | закрепить/открепить |
| `PATCH` | `/notes/:id/todo/:todoId` | переключить пункт |
| `DELETE` | `/notes/:id` | удалить + удалить Seasons-проекцию |
| `POST` | `/media/upload` | multipart → Media Hub (local fallback) |
| `GET` | `/media/:id/file` | прокси бинарника Media Hub |
| `GET` | `/media/local/:filename` | локальный/seed-файл |
| `GET` | `/media/library` | библиотека Media Hub |
| `GET` | `/mcp/tools` | контракты MCP |
| `POST` | `/mcp` | JSON-RPC 2.0 MCP |

Swagger: `http://localhost:3060/api/docs`.

## 7. MCP (`:4340/mcp`)

14 инструментов: `boards_list_boards`, `boards_get_board`, `boards_create_board`,
`boards_update_board`, `boards_manage_members`, `boards_list_notes`, `boards_post_note`,
`boards_patch_note`, `boards_move_note`, `boards_pin_note`, `boards_toggle_todo`,
`boards_delete_note`, `boards_sync_seasons`, `boards_list_actors`.

Транспорты: HTTP JSON-RPC (`server/src/mcp/boards-mcp.http.ts`), stdio
(`boards-mcp.stdio.ts`) и Nest-эндпоинт `/api/mcp`. MCP всегда идёт в контуре `isMcp = true`
и подчиняется `allowAgents`.

## 8. Интеграции

### Lemon Seasons (`@lemon/seasons-neurons`)

- Stream: `lemon-boards`; feed: `boards-<slug>` (настраивается).
- `SeasonsCombinatorBridge.ensureTopology()` создаёт stream/feed.
- `ingestNote()` проецирует заметку: контент, теги, todoList, images, mediaAssetIds,
  metadata (доска, координаты, персонаж, ПК, pinned, allowAgents).
- `externalId = lemon-boards:<boardId>:note:<noteId>` → идемпотентный upsert.
- Best-effort: таймаут 3.5 с, ошибка не ломает создание заметки. При успехе
  `board_notes.seasons_note_id` сохраняется.
- Удаление заметки удаляет Seasons-note (best-effort).

### Lemon Media Hub (`@lemon/media-hub-neurons`)

- Логин `loginAdmin(username, password)` из env, затем `addMedia()` (multipart).
- URL `/api/media/:assetId/file` проксируется через API (с авторизацией).
- Если хаб недоступен — локальный fallback в `uploads/media`, URL `/api/media/local/...`.
- Лимит загрузки 50 МБ; принимаются image/audio/video/pdf.

### Персонажи

`ActorsService` берёт канонический ростер `@lemon/heroes-sdk` и обогащает живым
`GET :3010/api/actors` (кэш 60 с). В заметку пишется снимок:
`actorId`, `actorName`, `actorAvatar` (avatarIcon), `actorAccent`, `actorTitle`.

### ПК-1 / ПК-2 / ПК-3

Рабочая станция выбирается в шапке, уходит заголовком (ASCII `PC-N`), сохраняется в
`workstation_user` заметки и в metadata Seasons. На карточке отображается чипом.

## 9. Frontend

- Angular 18 standalone, OnPush, signals, `@if/@for`, Tailwind 3 + `@lemon/themes`.
- Роуты: `/boards` (каталог), `/boards/:slug` (полноэкранный холст).
- **Полноэкранный режим:** `.board-fullscreen` фиксируется под шапкой (`top: 64px`),
  страница доски не скроллится. `BoardCanvas` через `ResizeObserver` считает `fitScale =
  min(stageW / boardW, stageH / boardH)`; пользовательский зум — множитель над fit
  (`100%` = весь холст на экране). Шапка доски и панель фильтров/зума — плавающие
  стеклянные «острова» (`pointer-events-none` у обёрток, `auto` у панелей).
- **Медиа-макросы:** `BoardMacroDock` — вертикальное меню из шести карточек
  (музыка/фото/видео/календарь/todolist/idea) справа, верхний край прижат к верху холста
  с отступом ~30 px от шапки. Список растёт сверху вниз.
  Клик отдаёт `kind`; `BoardWorkspacePage` открывает `QuickNoteComposer` по центру с
  предзаполненными `style`, `content`, `tags`, а для календаря — `eventAt`.
- Компоненты: `BoardTopbar`, `BoardToolbar`, `BoardCanvas`, `BoardMacroDock`,
  `BoardNoteCard`, `BoardScenery`, `QuickNoteComposer`, `NoteEditModal`,
  `BoardCreateModal`, `BoardSettingsModal`, `PinnedTray`, `MediaPlayer`,
  `TodoProgress`, `ActorAvatar`, `ToastHost`.
- **Карикатурные сцены:** `BoardScenery` рисует нижнюю сцену по пресету — город
  (pastel-day), сад с теплицей (mint-garden), горы с обсерваторией (lavender-dusk),
  пляж с океаном (sunset-peach), космическую станцию с планетой (midnight-ink).
- Store: `BoardWorkspaceStore` — загрузка, фильтры, оптимистичные pin/todo/delete,
  drag-save, зум, участники, Seasons-синхронизация.
- API-сервис: `BoardsApiService`; идентичность — `IdentityService` + interceptor.
- Дизайн: пастельный градиент, стеклянные карточки, пины, сетка/точки/волны/звёзды,
  5 пресетов стиля, тёмный `midnight-ink`.

## 10. Тесты и проверка

```powershell
npm run sdk:test        # геометрия, темы, приватность, todo
npm run api:test        # 4 интеграционных сценария на реальном PostgreSQL
npm run api:build
npm run web:build
```

- SDK-тесты: `packages/boards-sdk/test/boards-sdk.test.ts` (11 тестов).
- API-тесты: `server/test/boards.test.ts` — CRUD, clamp, todo, pin, фильтры,
  приватность, участники, allowAgents, MCP guardrails.
- API-тесты используют `DATABASE_URL` (по умолчанию локальная БД `:5446`) и
  создают/удаляют собственные доски.

## 11. Ограничения текущего этапа

- Нет realtime WebSocket/SSE между вкладками (перезагрузка подхватывает изменения).
- Кросс-ссылки между досками и TimeLines-нотами не реализованы (есть капсула-ссылка).
- Undo-удаление не реализовано: удаление мгновенное, без confirm.
- MCP реализован в JSON-RPC-стиле LemonStack; OAuth/Streamable HTTP SDK не подключён.
