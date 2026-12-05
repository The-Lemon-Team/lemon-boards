# 🍋 Lemon Boards

Ограниченная пастельная доска LemonStack: закрепляйте заметки, прикрепляйте медиа и
слушайте музыку прямо на холсте, ведите todo-прогресс, работайте от лица персонажей
Lemon Heroes и станций **ПК-1 / ПК-2 / ПК-3**. Приватность и запрет AI-агентам — как в
TimeLines. Сообщения живут на холсте, в общем чат-доке и проецируются в
**lemon-seasons-neurons** и/или **Lemon Universe TimeLines**.

![Lemon Boards](docs/preview.png)

![Рабочая доска](docs/preview-board.png)

## Что умеет

- 🗒️ **Заметки 9 стилей** — сообщение, облако тегов, стикер, фото, аудио, видео, todo,
  идея и календарное событие.
- 📌 **Закрепление** — `is_pinned`, панель «Закреплённые», быстрый unpin, фильтр.
- 🖥️ **Фиксированный холст 1:1** — один board-юнит = один CSS-пиксель, поэтому карточки
  сообщений всегда одного размера. Холст не масштабируется; его можно только панорамировать,
  сцена на фоне статична.
- 💬 **Чат-док** — общая лента сообщений внизу: пишет в ту же доску, открывает и
  закрепляет заметки. Компонент живёт в `@lemon/universe-ui` и используется ещё и в TimeLines.
- 🧩 **Tool panels** — «Закреплённые» и история сообщений в левой дальней колонке,
  «Макросы» справа; панели стеклянные, в теме доски и не масштабируются. `Panel1`/`Panel2`
  вынесены кнопками в шапку и раскрывают секцию под ней.
- 🎛️ **Вертикальное меню макросов справа** — 6 быстрых действий: «Музыка», «Фото»,
  «Видео», «Календарь», «Todolist», «Idea». Прижато к верху и растёт вниз.
- 🎨 **5 стилей доски** — каждый со своей карикатурной сценой внизу холста.
- 🧲 **Drag & drop** внутри ограниченного холста с серверным clamping и `zIndex`.
- 🎭 **Персонажи** — 24 канонических героя из Lemon Heroes, SVG-аватары, снимок автора.
- 🖥️ **ПК-1/ПК-2/ПК-3** — атрибуция рабочей станции в шапке и на карточке.
- 🎧 **Медиа-плеер** — play/pause, seek, громкость, скорость, следующий трек, видео.
- ✅ **Todo** — чек-лист с прогресс-баром и процентом на карточке.
- 🔒 **Privacy + allowAgents** — публичная/приватная доска, участники и роли,
  полный запрет MCP/агентам/токенам.
- 🍋 **Lemon Seasons** — привязка stream/feed, best-effort проекция, ручная синхронизация;
  интеграция включается в настройках или остаётся выключенной для автономной доски.
- 🕒 **Lemon Universe TimeLines** — зеркало доски в TimeLine board; при включённых
  Seasons работает сквозной режим TimeLines → Seasons без дублей. Новая доска из UI
  стартует автономной, интеграции включаются в настройках.
- 🤖 **MCP** — 14 инструментов для агентов с соблюдением guardrails.

## Холст, острова и чат

Холст фиксированного размера рендерится в масштабе 1:1: `1 board-юнит = 1 CSS-пиксель`.
Никакого fit/zoom нет — размер заметки предсказуем на любом экране. Если карта больше
вьюпорта, её можно панорамировать мышью/колесом; сцена, градиент и паттерн фона остаются
статичными и адаптируются к мобильным/средним экранам.

Поверх холста — отдельные «острова»:

- **Шапка доски** сверху;
- **Поиск** — отдельный остров под шапкой, вне её контейнера;
- **Закреплённые** — левая дальняя колонка (на месте Panel1);
- **Макросы** — правая колонка;
- **Panel1 · Ресурсы** и **Panel2 · Фильтры** — кнопки в шапке доски; по нажатию под
  шапкой раскрывается секция с интеграциями Seasons/TimeLines или с фильтрами
  (персонаж, стиль, закреплённые, теги, сброс);
- **Чат доски** — лента + композер внизу. Сообщение из чата становится обычной заметкой
  в центре доски и сразу попадает в ленту.

На узких экранах панели по умолчанию скрыты и открываются боковыми переключателями;
чат остаётся доступным снизу.

Меню «Макросы» стоит справа: верхний край прижат к верху холста с отступом от
информационной плашки доски, а карточки растут вниз в порядке списка:

- **Музыка / Фото / Видео** — открывают окно с нужным стилем, заголовком и тегом;
  остаётся прикрепить файл через «Медиа»;
- **Календарь** — создаёт заметку `CALENDAR` с датой и временем события (`eventAt`),
  предзаполненной на ближайший час; дата видна бейджем на карточке;
- **Todolist** — открывает окно с уже раскрытым редактором чек-листа и стилем `TODO`;
- **Idea** — простой макрос с лампочкой: `IDEA`, заголовок «Новая идея» и тег `идея`.

## Темы и карикатуры

| Тема | Сцена внизу холста |
| :--- | :--- |
| **Pastel Day** | Пастельный город, деревья, воздушный шар и облака |
| **Mint Garden** | Холмы, теплица, деревья, клумбы и бабочки |
| **Lavender Dusk** | Горные хребты, луна, обсерватория с телескопом и светлячки |
| **Sunset Peach** | Пляж, океанские волны, пальмы, зонт, парусник и закатное солнце |
| **Midnight Ink** | Космическая станция, планета с кольцом, ракета и звёздное небо |

Превью: [Mint Garden](docs/preview-theme-mint.png),
[Lavender Dusk](docs/preview-theme-lavender.png),
[Sunset Peach](docs/preview-theme-sunset.png).

## Порты

| Сервис | Порт |
| :--- | :--- |
| Web | **4260** |
| API / Swagger | **3060** / `:3060/api/docs` |
| MCP (HTTP JSON-RPC) | **4340** |
| PostgreSQL | **5446** |

## Быстрый старт

```powershell
# 1. зависимости (SDK → server → web)
npm run install:all

# 2. база
npm run db:up            # docker compose --profile local-db up -d postgres

# 3. API (http://127.0.0.1:3060/api)
npm run api:start

# 4. Web (http://127.0.0.1:4260)
npm run web:start
```

Откройте **http://localhost:4260** — демо-доски `ideas` (публичная) и `personal`
(приватная, агентам запрещено) создаются автоматически при первом запуске.

Для LAN-стенда скопируйте `.env.example` в `.env` и замените `127.0.0.1` на
`192.168.1.100` (или используйте `docker compose --profile local-db up -d`).

### Переменные окружения

См. [`.env.example`](./.env.example). Ключевые:

- `DATABASE_URL` — PostgreSQL (`lemon_boards_db`);
- `LEMON_TIMELINES_API_URL` — персонажи/профили Lemon Universe;
- `LEMON_TIMELINES_URL` — TimeLines API для зеркала доски (по умолчанию `:3010`);
- `LEMON_TIMELINES_WEB_URL` — браузерный URL TimeLines для ссылки в Panel1 (`:4210`);
- `LEMON_SEASONS_URL` + `LEMON_SEASONS_TOKEN` — привязка нейронов;
- `LEMON_SEASONS_WEB_URL` — браузерный URL feed-app для ссылки в Panel1 (`:5180`);
- `LEMON_MEDIA_HUB_URL` + `LEMON_MEDIA_HUB_USERNAME/PASSWORD` — медиа;
- `DEFAULT_MCP_AGENT_PROFILE_ID` — профиль MCP-агента.

## Docker

```powershell
# БД + API + MCP + Web (образы собираются из контекста LemonStack, нужны соседние репозитории)
docker compose --profile local-db up -d --build
```

- контейнеры публикуют `3060` (API), `4260` (Web), `4340` (MCP), `5446` (Postgres);
- для контейнера API используется `API_DATABASE_URL` (`host.docker.internal:5446`), для
  локальных запусков — `DATABASE_URL` (`127.0.0.1:5446`);
- сборка образов проверена: `lemon-boards-api` и `lemon-boards-web` стартуют и отвечают
  `200` (`/api/health`, `/`); в compose web проксирует `/api` на сервис `api:3060`.

## API

Swagger: `http://localhost:3060/api/docs`.

```http
GET    /api/boards
POST   /api/boards
GET    /api/boards/:slug
PATCH  /api/boards/:slug
GET    /api/boards/:slug/notes
POST   /api/boards/:slug/notes
PATCH  /api/notes/:id
PATCH  /api/notes/:id/position
PATCH  /api/notes/:id/pin
PATCH  /api/notes/:id/todo/:todoId
DELETE /api/notes/:id
POST   /api/media/upload
POST   /api/boards/:slug/seasons/sync
POST   /api/mcp
```

Идентичность — заголовки `x-profile-id`, `x-profile-name` (percent-encoded),
`x-profile-type`, `x-workstation-user` (`PC-1`…), `x-mcp-client`. Без заголовков
используется профиль «Мой Дом (Игрок)» и `ПК-1`.

## MCP

```bash
curl -s http://127.0.0.1:4340/mcp \
  -H 'Content-Type: application/json' \
  -H 'x-mcp-client: true' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Инструменты: `boards_list_boards`, `boards_get_board`, `boards_create_board`,
`boards_update_board`, `boards_manage_members`, `boards_list_notes`,
`boards_post_note`, `boards_patch_note`, `boards_move_note`, `boards_pin_note`,
`boards_toggle_todo`, `boards_delete_note`, `boards_sync_seasons`, `boards_list_actors`.

На досках с `allowAgents=false` MCP получает `403` (и не может создать такую доску).

## Проверка

```powershell
npm run sdk:test     # 11 тестов SDK
npm run api:test     # 4 интеграционных теста (PostgreSQL)
npm run api:build
npm run web:build
```

## Документация

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — архитектура, модель, API, инварианты.
- [`docs/ADAPTATION.md`](./docs/ADAPTATION.md) — отличия от исходных документов.
- [`AGENTS.md`](./AGENTS.md) — правила для агентов и разработчиков.
- Скриншоты: [`preview-board.png`](./docs/preview-board.png),
  [`preview-pinned.png`](./docs/preview-pinned.png),
  [`preview-composer.png`](./docs/preview-composer.png),
  [`preview-dark.png`](./docs/preview-dark.png).
- Исходные документы: [`code_artifact.md`](./code_artifact.md),
  [`nest_js_prisma.md`](./nest_js_prisma.md),
  [`pastel_board_design_system.md`](./pastel_board_design_system.md).

## Стек

Angular 18 (standalone, signals) · NestJS 10 · PostgreSQL 16 · Tailwind 3 ·
`@lemon/themes` · `@lemon/heroes-sdk` · `@lemon/seasons-neurons` ·
`@lemon/media-hub-neurons` · Docker · Projectarium.
