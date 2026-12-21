# Производительность, SQL и Perf-телеметрия

Правило фиксирует инварианты производительности Lemon Boards, подтверждённые профилированием.
Не откатывайте эти паттерны при добавлении новых фич.

## 1. Backend и PostgreSQL

- **Одиночные чтения без транзакций**: `DatabaseService.query()` использует `this.pool.query()` напрямую; `withTransaction()` — только для реально многошаговых атомарных записей.
- **Лёгкие проверки доступа**: в `BoardAccessService.requireBoard()` / `requireNote()` передавайте `{ light: true }`, если методу не нужны агрегатные счётчики заметок и вложенные папки.
- **Батчинг вместо циклов `INSERT`/`UPDATE`**: для массовых вставок (шаблоны квестов, шаги чек-листов, раскладка) используйте один запрос с `unnest(...)`, а не цикл `await client.query(...)`.
- **Динамический `WHERE` и индексы**: стройте `WHERE` по активным фильтрам, не оставляйте десятки `$N IS NULL OR ...`, мешающих планировщику.
- **ETag / `304 Not Modified` и gzip**: списки заметок поддерживают `ETag`/`If-None-Match`; большие JSON-ответы (>= 1 KB) сжимаются `httpCompressionMiddleware`.
- **Таймауты и закрытие потоков**: каждый серверный `fetch()` обязан иметь `AbortSignal.timeout(...)`; прокси-потоки медиа закрываются через `res.on('close')` + `stream.on('error')`.

## 2. Frontend (Angular 18)

- **Вне `NgZone`**: таймеры поллинга, `pointermove`/resize-обработчики, `scroll`-слушатели и rAF-циклы запускаются через `NgZone.runOutsideAngular()`, возвращаясь в зону только при реальном изменении состояния.
- **Drag & Drop**: один `requestAnimationFrame` на кадр, кэшированный `DOMRect` hit-test вместо `document.elementsFromPoint()` на каждом `pointermove`, GPU `translate3d` для ghost-карточек.
- **Стабильные ссылки и кэш `Intl`**: не пересоздавайте `new Intl.DateTimeFormat` внутри циклов/рендера (выносите в модульные синглтоны); при `304`/одинаковых данных не клонируйте сигналы `board`/`notes`.
- **Модалки и CSS**: запрещены `:has(.modal-backdrop)` и `backdrop-filter: blur(...)` на `.modal-backdrop`; крупные режимы и модалки подгружаются через `@defer (...; prefetch on idle)`.
- **Трекинг `@for`**: на изменяемых списках (медиа, задачи, комментарии) не используйте голый `track $index` — трекайте по стабильному ключу (`item.id`, `item.url || $index`).

## 3. Сбор метрик (`?perf=1`)

- Телеметрия **выключена по умолчанию** (0 overhead в продакшене).
- Backend: запуск с `PERF_LOG_ENABLED=1 PERF_SLOW_SQL_MS=20`, эндпоинты `GET /api/health/perf`, `POST /api/health/perf/reset`, `POST /api/health/perf/dump`.
- Frontend: `?perf=1` в URL включает компактный HUD (`💾 Сохранить`, `↺`) и `window.__lemonBoardsPerf`.
- Объединённые FE+BE дампы сохраняются в игнорируемую `.verify/perf-reports/` и никогда не коммитятся.
