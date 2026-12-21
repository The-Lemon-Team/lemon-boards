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
- **Fixed-size canvas** — карта рендерится 1:1 (один board-юнит = один CSS-пиксель) без
  скроллов страницы и без zoom; размер сообщений предсказуем. Вьюпорт только панорамирует
  карту, фон/сцена остаются статичными, панели — «острова».
- **Chat composer + message column** — общий композер `@lemon/universe-ui` снизу; «Закреплённые»
  визуальным стеком и история сообщений (10 + подгрузка) в левой дальней колонке; «Макросы» справа.
  `Panel1`/`Panel2` открываются секцией под шапкой. Панели не масштабируются и тематизируются под Board.
- **Optional integrations** — доска может быть автономной, проецироваться в Lemon
  Seasons, в TimeLines или в сквозной режим TimeLines → Seasons.
- **Privacy + agent flag** — как в TimeLines: `PRIVATE`/`PUBLIC`, участники и
  `allowAgents` (запрет AI-агентам, MCP и токенам).
- **Lemon Seasons neurons** — каждая доска привязана к stream/feed и проецирует заметки.

## 2. Место в LemonStack

| Компонент | Роль |
| :--- | :--- |
| **lemon-boards** (этот репозиторий) | Web `:4260`, API `:3060`, MCP `:4340`, PostgreSQL `:5446` |
| `lemon-universal` `:3010` | Канонические персонажи `/api/actors`, профили, TimeLines (в т.ч. зеркало Board → TimeLine board) |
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
- Холст рендерится **1:1**: `1 board-юнит = 1 CSS-пиксель`. Нет `fitScale` и нет
  пользовательского zoom, поэтому карточка заметки всегда одного размера на любом экране.
  Клиент считает координаты клика напрямую: `x = clientX - boardRect.left`,
  `y = clientY - boardRect.top`.
- Вьюпорт не скроллит страницу: карта фиксированного размера может быть больше экрана и
  панорамируется внутри `.board-stage`. На маленьком экране внешние заметки достаются
  панорамированием; панели/чат остаются островами поверх.
- **Статичный фон:** `.board-backdrop` со сценой лежит вне перемещаемого
  `.board-surface`. Pan двигает только слой сообщений; градиент, паттерн и сцена остаются
  неподвижными. На мобильных/средних экранах сцена получает собственную высоту (`46–62vh`).
- **Рабочая область прозрачна:** `.board-surface.board-surface--full` не рисует
  собственный градиент/`::after`; заметки лежат поверх общего фона, а не поверх
  непрозрачной центральной карточки.
- Навигация: перетаскивание фона панорамирует карту (порог 4 px, клик без сдвига создаёт
  заметку), колесо панорамирует. Кнопок zoom/`100%` больше нет.
- Карточки заметок компактнее оригинала в 1.25× (`transform: scale(0.8)`,
  `transform-origin: bottom center`) — якорь остаётся на кончике пина.
- Перетаскивание — собственная pointer-директива `appBoardDrag` (порог 4 px,
  `bringToFront` через `zIndex = max + 1`). CDK не используется: он конфликтует с
  границами контейнера и transform-контекстом.
- **Поиск — отдельный остров** под шапкой, вне контейнера header. Шапка, поиск, tool-панели
  и чат-док — независимые «острова»; на узких экранах панели скрыты и открываются
  боковыми переключателями, чат остаётся снизу.
- **Tool panels:** «Закреплённые» — левая дальняя колонка (место Panel1): визуальный стек
  карточек с пейджером `‹ n/N ›`, под ним история сообщений (первые 10, дальше — по скроллу).
  Плитка закреплённых держит собственную высоту (превью в две строки), а история занимает
  остаток колонки и скроллится отдельно — длина текста в одной части не меняет размер другой.
  «Макросы» — справа. `Panel1 · Ресурсы` и `Panel2 · Фильтры` открываются секцией под шапкой.
  Все панели используют CSS-переменные темы Board и не входят в перемещаемый слой карты.
- **Чат-док** — только отправка (`min(680px, 100vw - 24px)`), выровнен с поисковым островом;
  история живёт в левой колонке, поэтому лента и композер разделены. Отправка создаёт обычную
  заметку в центре доски; клик по сообщению истории центрирует карту, 📌 синхронизирует закрепление.
- Quick composer открывается в точке клика, у краёв флипается по X/Y. Окно компактное
  (330 px, textarea на 2 строки, иконки стилей без подписей); медиа-макрос открывает то же
  окно по центру с предзаполненным стилем и тегами.

## 5. Модель данных

Runtime-схема — `server/src/database/boards.schema.ts` (идемпотентный DDL при старте).
Зеркало для документации — [`prisma/schema.prisma`](../prisma/schema.prisma).

### `boards`

`id`, `slug`, `title`, `description`, `width`, `height`, `style JSONB`, `privacy`,
`allow_agents`, `owner_profile_id/name`, `default_actor_id`, `tower_element`,
`seasons_stream_slug`, `seasons_feed_slug`, `seasons_enabled`,
`board_kind` (`CANVAS|TIMELINE`), `board_mode` (`SIMPLE|VERTICAL_TIMELINE|HORIZONTAL_TIMELINE|DIARY|DESKTOP`),
`semantic_kind`, `hashtags[]`, `vibe_id`, `timeline_appearance JSONB`,
`filter_presets JSONB` (глобальные пресеты фильтров), `desktop_config JSONB` (виджеты рабочего стола и флаг `hideDesktopNotes`), `satellites JSONB` (спутники холста, синхронизируемые между «Рабочим столом» и «Простой доской»), `flow_id`,
`timelines_enabled`, `timelines_board_id`, `timelines_board_slug`, `timelines_board_url`,
`timelines_link`, `timelines_synced_at`, `timelines_backfilled_at`, `timelines_sync_error`,
`is_archived`, `is_default`, timestamps. Режим интеграции вычисляется как
`NONE | SEASONS | TIMELINES | TIMELINES_SEASONS`.

`style` — `BoardStyleConfig`: `preset`, `gradient[3]`, `pattern`, `accent`, `cardTint`,
`cardOpacity`, `isDark`, `decorations`.

Дополнительные таблицы:
- `board_favorites` — избранные доски профиля (`board_id`, `profile_id`);
- `board_cross_links` — двусторонние ссылки между заметками разных досок;
- `board_projectarium_links` / `board_projectarium_link_boards` — токенизированный read-доступ Projectarium.

### `board_members`

`(board_id, profile_id)` PK, `profile_name/type`, `role`, `can_post`, `can_pin`,
`added_by_profile_id`, `created_at`.

### `board_notes`

Позиция (`x`, `y`, `z_index`, `width`),
стиль (`MESSAGE|CLUSTER|STICKY|PHOTO|AUDIO|VIDEO|TODO|IDEA|CALENDAR`),
заголовок (`title`), семантический тип (`semantic_type`: `thought|proposal|action`),
`mood_emoji`, дата/время дня (`date_key`, `time`, `time_minutes`, `occurred_at`),
снимок персонажа (`actor_id/name/avatar/accent/title` + `sub_actor_id/name/avatar`), `workstation_user`,
автор (`author_profile_id/name`), контент, `status_emoji`, `accent_color`, `has_pin`,
`is_pinned` + `pinned_at`, `is_favorite` + `favorited_at`, `is_pinned_to_hero`,
ответ (`reply_to_note_id/author_name/text_snippet`), снимки погоды и момента мира (`weather`, `world_moment`),
`tags[]`, ссылка (`link_title/url`), `media JSONB`, `todo_items JSONB`, `event_at` (дата события для `CALENDAR`),
`seasons_note_id/synced_at`, `timelines_note_id/synced_at`,
`source_note_id/synced_at/payload`, `hidden_at`, `deleted_at` (soft-delete).

Снимок персонажа хранится в заметке, чтобы доска рендерилась без живого Lemon Universe.

## 6. API (prefix `/api`)

| Метод | Эндпоинт | Назначение |
| :--- | :--- | :--- |
| `GET` | `/health` | DB, actors, seasons, media hub |
| `GET` | `/actors` | 24 персонажа + live-обогащение из Lemon Universe |
| `GET` | `/boards` | доступные доски (privacy-aware) |
| `POST` | `/boards` | создать доску (стиль, privacy, allowAgents) |
| `GET` | `/boards/:slug` | доска + участники + счётчики |
| `PATCH` | `/boards/:slug` | стиль/приватность/агенты/размер/`boardMode`/`filterPresets`/`desktopConfig` |
| `PATCH` | `/boards/:slug/favorite` | переключить избранное для доски |
| `DELETE` | `/boards/:slug` | архивировать |
| `POST` | `/boards/:slug/members` | добавить/обновить участника |
| `DELETE` | `/boards/:slug/members/:profileId` | удалить участника |
| `GET` | `/boards/:slug/notes` | фильтры `tag/actorId/style/pinned/search/workstationUser` |
| `POST` | `/boards/:slug/notes` | создать заметку (clamp + персонаж + seasons) |
| `POST` | `/boards/cross-links` / `DELETE /boards/cross-links/:id` | кросс-ссылки между заметками |
| `POST` | `/boards/agent/summary` | агентная сводка / итоги сессии |
| `GET` | `/boards/:slug/summary` | pinned/media/todo-сводка |
| `GET` | `/boards/:slug/seasons` | статус привязки |
| `POST` | `/boards/:slug/seasons/sync` | выгрузить все заметки в фид |
| `POST` | `/boards/:slug/timelines/sync` | синхронизация с TimeLines |
| `GET` | `/boards/:slug/integrations` | режим, ссылки и статусы Seasons/TimeLines для Panel1 |
| `GET` | `/notes/:id` | заметка |
| `PATCH` | `/notes/:id` | контент/стиль/теги/медиа/todo/пин/персонаж |
| `PATCH` | `/notes/:id/position` | drag & drop (clamp, `bringToFront`) |
| `PATCH` | `/notes/:id/pin` | закрепить/открепить |
| `PATCH` | `/notes/:id/favorite` | добавить/убрать из избранного |
| `PATCH` | `/notes/:id/todo/:todoId` | переключить пункт |
| `PATCH` | `/notes/:id/hidden` | скрыть/вернуть заметку |
| `DELETE` | `/notes/:id` | soft-delete + удалить Seasons/TimeLines-проекцию |
| `POST` | `/notes/:id/restore` | восстановить удалённую заметку (Undo) |
| `*` | `/timelines/*` | совместимый REST-контур TimeLines (`boards`, `notes`, `cross-links`, `agent/summary`) |
| `POST` | `/media/upload` | multipart → Media Hub (local fallback) |
| `GET` | `/media/:id/file` | прокси бинарника Media Hub |
| `GET` | `/media/local/:filename` | локальный/seed-файл |
| `GET` | `/media/library` | библиотека Media Hub |
| `GET` | `/satellites/catalog` | каталог доступных и планируемых спутников холста |
| `GET` | `/satellites/weather` | кэшированный прокси живой погоды (Open-Meteo + офлайн fallback) |
| `GET` | `/mcp/tools` | контракты MCP |
| `POST` | `/mcp` | JSON-RPC 2.0 MCP |

Swagger: `http://localhost:3060/api/docs`.

## 7. MCP (`:4340/mcp`)

19 инструментов: `boards_list_boards`, `boards_get_board`, `boards_create_board`,
`boards_update_board`, `boards_favorite_board`, `boards_manage_members`,
`boards_list_notes`, `boards_post_note`, `boards_patch_note`, `boards_move_note`,
`boards_pin_note`, `boards_favorite_note`, `boards_create_cross_link`,
`boards_post_agent_summary`, `boards_toggle_todo`, `boards_delete_note`,
`boards_restore_note`, `boards_sync_seasons`, `boards_list_actors`.

Транспорты: HTTP JSON-RPC (`server/src/mcp/boards-mcp.http.ts`), stdio
(`boards-mcp.stdio.ts`) и Nest-эндпоинт `/api/mcp`. MCP всегда идёт в контуре `isMcp = true`
и подчиняется `allowAgents`.

## 8. Интеграции

### Lemon Seasons (`@lemon/seasons-neurons`)

- Stream: `lemon-boards`; feed: `boards-<slug>` (настраивается).
- API — `LEMON_SEASONS_URL` (`:3001`), браузерная лента — `LEMON_SEASONS_WEB_URL`
  (`:5180`); Panel1 строит ссылку `/all/<feedSlug>` на web-URL.
- `SeasonsCombinatorBridge.ensureTopology()` создаёт stream/feed.
- `ingestNote()` проецирует заметку: контент, теги, todoList, images, mediaAssetIds,
  metadata (доска, координаты, персонаж, ПК, pinned, allowAgents).
- `externalId = lemon-boards:<boardId>:note:<noteId>` → идемпотентный upsert.
- Best-effort: таймаут 3.5 с, ошибка не ломает создание заметки. При успехе
  `board_notes.seasons_note_id` сохраняется.
- Удаление заметки удаляет Seasons-note (best-effort).

### Lemon Universe TimeLines

- API — `LEMON_TIMELINES_URL` (`:3010`, `/api/timelines`); браузерное приложение —
  `LEMON_TIMELINES_WEB_URL` (`:4210`); Panel1 строит `/timelines/<boardSlug>` на web-URL.
- Новая доска (UI/API/MCP) создаётся **автономной** (`seasonsEnabled=false`,
  `timelinesEnabled=false`); интеграции включаются в настройках. Демо/seed-доски
  создаются с `seasonsEnabled=true`, чтобы показывать привязанную ленту.
- При включении `timelinesEnabled` сервис идемпотентно находит или создаёт TimeLine board
  `boards-<slug>` (title, privacy, allowAgents, hashtags, Seasons slugs) и сохраняет
  `timelines_board_id/slug/url` в доске.
- Сообщение проецируется через `POST /api/timelines/notes` (текст, теги, снимок персонажа,
  mediaAssetIds, author profile); id сохраняется в `timelines_note_id`.
- Удаление заметки удаляет и TimeLines-note (best-effort).
- **Сквозной режим `TIMELINES_SEASONS`:** если включены обе интеграции, Boards пишет в
  TimeLines, а TimeLines сам проецирует сообщение в Seasons; прямой Seasons-ingest не
  дублируется. При недоступности TimeLines остаётся best-effort fallback в Seasons.
- Все вызовы ограничены таймаутом и не блокируют создание заметки.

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
- **Фиксированный режим:** `.board-fullscreen` фиксируется под шапкой (`top: 64px`),
  страница доски не скроллится. `BoardCanvas` рендерит карту в масштабе **1:1** без
  `fitScale`/zoom; `.board-scale` только панорамируется. Сцена вынесена в
  `.board-backdrop` и не участвует в transform слоя сообщений.
- **Пять режимов просмотра (`BoardViewMode`):**
  `board` (`SIMPLE`) | `feed` (`VERTICAL_TIMELINE`) | `horizontal` (`HORIZONTAL_TIMELINE`) |
  `diary` (`DIARY`) | `desktop` (`DESKTOP`), синхронизируются с `board.boardMode` и `localStorage`.
  - **Простая (`board` / `BoardCanvas`):** стеклянный 4-колоночный контейнер `.board-frame`
    (мысли/заметки, задачи, идеи/кластеры, медиа/события) поверх 1:1 холста, drag между
    колонками, компактные пузырь-карточки, инспект-модал (`⤢`) и кнопка «Выровнять».
  - **Вертикальный (`feed` / `BoardFeedView`):** хронологическая лента с toggle плотности
    (`Компактные/Полные`), направлением сортировки, полосой чипов дней и sticky-заголовками.
  - **Горизонтальный (`horizontal` / `BoardHorizontalTimeline`):** суточная шкала 24ч со
    светилом, сменой дня/ночи (`HorizontalDayTimeService`) и дорожками заметок.
  - **Дневник (`diary` / `TimelineBoardView`):** структурированный режим чтения/ввода по дням.
  - **Рабочий стол (`desktop` / `BoardDesktopView`):** интерактивные виджеты
    (`ALL_NOTES_STACK`, `FILTER_STACK`, `MEDIA_GALLERY`, квесты и др.), режим скрытия
    свободных заметок (`hideDesktopNotes`) и возврат карточки в стопку.
  - **Спутники холста (`BoardSatellitesLayer` + `BoardSatellitesMenu`):** единый слой
    компаньонов на уровне доски для обоих свободных холстов (`Desktop` и `Simple Board`),
    дрейфующих по хаотичной/орбитальной траектории вокруг якоря (rAF вне `NgZone`,
    перестроение пути после DnD). Первый спутник — «Спутник погоды» (живая погода
    Open-Meteo + тестовый режим сигналов); задел под `HASHTAGS_AGENT` и `EASY_AGENT`.
- **Глобальные пресеты фильтров:** `BoardFilterPresetsBar` поверх всех режимов сохраняет
  пользовательские выборки в `board.filterPresets`.
- **Оптимизация бандла:** `BoardWorkspacePage` делегирует сцену (`BoardWorkspaceStage`),
  оверлеи (`BoardWorkspaceModals`) и интерфейс (`BoardWorkspaceHud`), а неактивные режимы,
  боковые рельсы и модалки грузятся лениво через `@defer`. Карточка `BoardNoteCard` делит
  экшн-бар (`BoardNoteActions`) и компактный вид (`BoardNoteBubble`).
- **Board settings modal:** использует CSS-переменные борды (`--board-card`,
  `--board-ink`, `--board-accent`), поэтому автоматически подхватывает светлую и
  тёмную тему. Диалог ограничен областью доски под шапкой (backdrop `absolute`, не
  `fixed`), панель не выше `680px`, а середина скроллится отдельно с явным
  тематизированным скроллбаром (`.modal-panel__scroll.board-scroll`); шапка и футер
  остаются на месте.
- **Layout:** отдельные «острова» — шапка (`BoardTopbar`), поиск
  (`BoardSearchIsland`), левые `BoardResourcesPanel` + `BoardToolbar`, правые
  `PinnedTray` + `BoardMacroDock`, нижний `BoardChatDock`. Все острова делят общий
  класс `.board-island`: стеклянная поверхность на CSS-переменных Board (`--board-card`,
  `--board-ink`, `--board-accent`) с единым border/blur/тенью, поэтому шапка выглядит
  так же, как панели, поиск и чат.
  На <=1200px левые панели по умолчанию скрыты, на <=900px — обе колонки; их открывают
  боковые переключатели. Чат на мобильных занимает `44vh` снизу.
- **Chrome layout:** шапка живёт в двух состояниях — полная трёхрядная и компактная
  однострочная (`BoardHeaderLayout = 'full' | 'compact'`, `localStorage`
  `lemon-boards:header-layout`). Компактная строка оставляет стрелку «назад», название,
  счётчики, переключатель «Карта/Лента» (на телефоне он уступает место названию) и кнопки
  «＋», «развернуть», «скрыть»; поиск и Panel1/Panel2 в ней не рендерятся, а колонки
  поднимаются под неё (`.board-fullscreen--header-compact`). Кнопка «Только холст» скрывает шапку, поиск, обе
  колонки и чат одним классом `.board-fullscreen--chrome-hidden`; на холсте остаётся
  единственный остров `BoardChromeRestore` («Показать панели»), который возвращает
  прежнюю раскладку. Режим чистого холста не пишется в `localStorage`, чтобы доска не
  открывалась пустой после перезагрузки; компактность шапки — наоборот, запоминается.
- **Общий чат:** `ChatFeedComponent` и `ChatComposerComponent` живут в
  `lemon-universal/packages/universe-ui` (`@lemon/universe-ui`) и используются и в
  Boards, и в TimeLines (`CHAT_FEED` режим). Boards адаптирует `BoardNoteView` →
  `ChatMessage`; TimeLines — `CloudDayNote` → `ChatMessage`.
- **Медиа-макросы:** `BoardMacroDock` — вертикальное меню из шести карточек
  (музыка/фото/видео/календарь/todolist/idea) справа, верхний край прижат к верху холста
  с отступом ~30 px от шапки; в компактном нижнем доке также доступны 6 быстрых кнопок.
  Клик открывает `QuickNoteComposer` по центру с предзаполненными `style`, `content`,
  `tags` и `eventAt`.
- Компоненты: `BoardTopbar`, `BoardViewSwitch`, `BoardSearchIsland`, `BoardFilterPresetsBar`,
  `BoardToolbar`, `BoardResourcesPanel`, `BoardWorkspaceStage`, `BoardWorkspaceHud`,
  `BoardWorkspaceModals`, `BoardCanvas`, `BoardFeedView`, `BoardFeedGuide`,
  `BoardHorizontalTimeline`, `BoardDesktopView`, `BoardDesktopWidget`, `TimelineBoardView`,
  `BoardMacroDock`, `BoardChatDock`, `BoardChromeRestore`, `BoardNoteCard`, `BoardNoteActions`,
  `BoardNoteBubble`, `BoardScenery`, `QuickNoteComposer`, `TimelineNoteModal`, `NoteEditModal`,
  `BoardCreateModal`, `BoardSettingsModal`, `PinnedTray`, `MediaPlayer`, `TodoProgress`,
  `ActorAvatar`, `ToastHost`, `@lemon/universe-ui` chat.
- **Карикатурные сцены:** `BoardScenery` рисует нижнюю сцену по пресету — город
  (pastel-day), сад с теплицей (mint-garden), горы с обсерваторией (lavender-dusk),
  пляж с океаном (sunset-peach), космическую станцию с планетой (midnight-ink).
- Store: `BoardWorkspaceStore` — загрузка, фильтры, оптимистичные pin/todo/delete,
  drag-save, участники, интеграции/Seasons-синхронизация.
- API-сервис: `BoardsApiService`; идентичность — `IdentityService` + interceptor.
- Дизайн: пастельный градиент, стеклянные карточки, пины, сетка/точки/волны/звёзды,
  5 пресетов стиля, тёмный `midnight-ink`.

## 10. Тесты и проверка

```powershell
npm run sdk:test        # геометрия, темы, приватность, todo, режимы интеграций
npm run api:test        # 5 интеграционных сценариев на реальном PostgreSQL
npm run api:build
npm run web:build
```

- SDK-тесты: `packages/boards-sdk/test/boards-sdk.test.ts` (13 тестов), включая режимы
  интеграций, сборку ссылок Seasons/TimeLines и разбор ссылки на TimeLine.
- API-тесты: `server/test/boards.test.ts` — CRUD, clamp, todo, pin, фильтры,
  приватность, участники, allowAgents, MCP guardrails, offline-интеграции;
  `server/test/timelines-import.test.ts` — Timeline Board, бэкфилл, идемпотентный sync,
  read-only гарды и наследование приватности (файлы гоняются последовательно).
- `server/test/unified-boards.test.ts` — режимы (`SIMPLE`/`DESKTOP` и др.), `filterPresets`,
  `desktopConfig`, кросс-ссылки, избранное, soft-delete + restore и `/api/timelines/*`.
- API-тесты используют `DATABASE_URL` (по умолчанию локальная БД `:5446`) и
  создают/удаляют собственные доски.

## 11. Ограничения текущего этапа

- Нет realtime WebSocket/SSE между вкладками и между Boards/TimeLines/Seasons
  (перезагрузка и ручная синхронизация подхватывают изменения).
- Зеркало TimeLines создаётся best-effort; при недоступности сервиса ссылка появится
  после повторного сохранения настроек, авто-repair-цикла нет.
- Кросс-ссылки между досками и TimeLines-нотами не реализованы (есть капсула-ссылка).
- Undo-удаление: `DELETE /api/notes/:id` делает soft-delete (`deleted_at`), а `POST /api/notes/:id/restore`
  восстанавливает сообщение (в UI — Undo-тост с кнопкой «Отменить» и `Ctrl+Z` / `Cmd+Z`).
- MCP реализован в JSON-RPC-стиле LemonStack; OAuth/Streamable HTTP SDK не подключён.
- **Timeline Board v1 — только чтение и только pull:** писать в дневник из Boards нельзя,
  удаление в TimeLines не отслеживается (запись остаётся, пока её не уберут вручную),
  правки старше 30 дней подтягиваются только кнопкой «Вся история», UI перепривязки нет.

## 12. Timeline Board (v1, читающий дневник)

Топорная интеграция с TimeLines: доска, весь привод которой — лента TimeLines.

- **Вид доски.** `board_kind = 'CANVAS' | 'TIMELINE'`; для `TIMELINE` карта, макросы,
  композер и чат скрыты, остаётся вертикальная лента-дневник с группировкой по дням.
- **Создание.** `POST /api/boards/from-timelines { link }` разбирает ссылку
  (`…/timelines/<slug>`, `…/api/timelines/boards/<ref>` или голый ref), резолвит TimeLine
  от имени вызывающего, наследует `privacy`/`allowAgents`, создаёт доску и делает бэкфилл.
- **Данные.** Снимок записи в `board_notes`: `source_note_id` + уникальный
  `(board_id, source_note_id)`, `occurred_at` (dateKey + time, Москва), `source_payload`
  (title/type/subActor/replyTo/crossRefs), `source_synced_at`, `hidden_at`.
  `origin`/`isEditable` выводятся из наличия `source_note_id`.
- **Синхронизация.** `POST /api/boards/:slug/timelines/sync`: первый прогон — вся история,
  дальше — окно 30 дней; `INSERT … ON CONFLICT (board_id, source_note_id) DO UPDATE …
  WHERE IS DISTINCT FROM`, поэтому повторный прогон не создаёт дублей и не трогает
  локальные пин/стиль. Ошибка TimeLines не ломает ленту (статус в `timelines_sync_error`).
- **Локальное.** Пин и «убрать из дневника» (`hidden_at`) — единственные локальные действия;
  удаление импортированной записи физически не выполняется. `PATCH /api/notes/:id/hidden`
  возвращает запись. `DELETE /api/notes/:id` для импортированной записи = скрытие.
- **Инварианты.** Публичная доска не может быть привязана к приватному TimeLine (`403`);
  `timelines_enabled` для `TIMELINE` не включается, иначе появится встречная
  `boards-<slug>` и петля push ↔ pull.
