# Адаптация стартовых документов под LemonStack

Исходные документы писались без знания экосистемы. Ниже — что изменено, почему и
где это закреплено в коде.

## 1. Сводная таблица

| Было в документе | Стало в LemonStack | Причина |
| :--- | :--- | :--- |
| Nest.js + **Prisma** + миграции | NestJS + `pg` + идемпотентный DDL при старте; `prisma/schema.prisma` — документационное зеркало | В `lemon-universal`, `lemon-tasks`, `lemon-economy` runtime работает на `pg`; Prisma-схемы лежат как reference. Единый способ поднимать схему — `CREATE TABLE IF NOT EXISTS` |
| Angular CDK `cdkDrag` + `cdkDragBoundary` | Своя pointer-директива `appBoardDrag` | CDK drag некорректно считает дельты внутри `transform: scale(zoom)`, а boundary не учитывает масштаб. Своя директива делит дельту на zoom и клампит в единицах доски |
| «Контейнер прокручивается внутри обёртки» | Полноэкранный холст: `fitScale` через `ResizeObserver`, без скроллов, панели — плавающие «острова» | Запрос «сделать без скроллов в полноэкранном формате»; 100% зума = весь холст на экране |
| Пустое место на холсте | Вертикальное меню из 6 макросов справа: «Музыка / Фото / Видео / Календарь / Todolist / Idea»; прижато к верху и растёт вниз, клик открывает окно с предзаполненным стилем, заголовком, тегом, а для календаря — датой | Запрос «замостить пространство визуальными элементами», добавить календарь, todolist и идеи |
| Абстрактный градиент/город | Карикатурные сцены внизу для каждой темы: город, сад с теплицей, горы с обсерваторией, пляж, космическая станция | Запрос «не простые холсты, а с карикатурами» |
| Tailwind CSS v4 | Tailwind 3.4 + `@lemon/themes` preset | В экосистеме Tailwind 3 и общий дизайн-пресет (`bg-platform`, `text-text-main`, тёмная тема) |
| Автор из `localStorage` (`authorName`, `authorAvatar`) | Профиль (`x-profile-id`) + канонический персонаж Lemon Heroes + `workstationUser` | Внутренний стек уже имеет профили, 24 персонажа и станции ПК-1/ПК-2/ПК-3; авторство должно быть совместимо с TimeLines/Economy |
| «MVP без авторизации» | Header-идентичность + privacy-контур + участники | Нужна приватность и запрет агентам «как в Timelines»; заголовки — тот же контракт, что у TimeLines MCP |
| `Board` без privacy | `privacy`, `allow_agents`, `board_members` | Прямой перенос инвариантов `timelines.privacy.ts` |
| `Note.hasPin` — только декор | `has_pin` (декор) **и** `is_pinned` + `pinned_at` | Запрос «доска с возможностью закреплять записи»: закрепление — first-class флаг, отдельная панель |
| Медиа не описаны | `media JSONB` + Media Hub + плеер | Нужны музыка/фото/видео и быстрый плеер; в экосистеме бинарники не хранят в БД |
| Нет todo | `todo_items JSONB` + прогресс-бар + MCP | Требование todolist + прогресс по количеству сделанных задач |
| Локальный Postgres + `docker-compose` | Stand `:3060/:4260/:4340/:5446`, Projectarium manifest | Port Shield: свободные порты, регистрация stand, совместимость с `192.168.1.100` |
| Нет привязки к Seasons | Stream `lemon-boards`, feed `boards-<slug>`, best-effort `ingestNote` | Требование «привязка lemon-seasons-neurons»; проекция идемпотентна по `externalId` |
| Нет MCP | 14 MCP-инструментов с guardrails | Внутренний стек управляется агентами; флаг `allowAgents` должен реально закрывать MCP |
| Дизайн-система Pastel Board | Сохранена, но на токенах `@lemon/themes`; добавлены 5 пресетов и тёмная тема | Нужна «доска в произвольном стиле» и совместимость с темой приложения |
| `authorAvatar` — URL/emoji | SVG-аватары `@lemon/heroes-sdk` | Единый визуальный язык персонажей |
| Модель `Note` | `BoardNote` с расширениями TimeLines-нот | Совместимость полей (actor snapshot, media, seasons id, pinned) |

## 2. Идентичность: почему заголовки в ASCII

HTTP-заголовки — latin1. Значение `ПК-1` или `Мой Дом (Игрок)` браузер/`HttpClient`
отправить не может (ошибка «invalid control characters»). Решение:

- станция отправляется как `PC-1`, сервер нормализует `PC-1 → ПК-1`;
- имя профиля отправляется `encodeURIComponent`, сервер делает `decodeURIComponent`.

Это совместимо с уже существующим `normalizeWorkstationUser()` в SDK и с MCP.

## 3. Что сознательно не стали копировать

- **`boards` внутри `lemon-universal`.** TimeLines уже занимает `timeline_boards`; новая
  сущность с тем же именем и другой геометрией создала бы путаницу. Lemon Boards —
  отдельный stand, как `lemon-tasks`/`lemon-heroes`.
- **Prisma-миграции.** Дублирование migration-runner поверх экосистемы усложнило бы
  деплой; схема поднимается идемпотентно, как в остальных сервисах.
- **SSE/WebSocket live-синхронизация.** Не входит в MVP; API и store готовы к добавлению
  (все изменения проходят через один store).
- **Undo-удаление.** В документе упоминался Undo-тост; сейчас удаление мгновенное с
  уведомлением. Для полноценного Undo нужен soft-delete/восстановление — вынесено в бэклог.

## 4. Где смотреть реализацию

- Геометрия/темы/приватность — `packages/boards-sdk/src/helpers.ts`.
- Схема БД — `server/src/database/boards.schema.ts`.
- Privacy/agents — `server/src/boards/board-access.service.ts`.
- Персонажи — `server/src/actors/actors.service.ts`.
- Seasons — `server/src/integrations/seasons-integration.service.ts`.
- Media — `server/src/integrations/media-integration.service.ts`.
- MCP — `server/src/mcp/boards-mcp.executor.ts`.
- UI — `web/src/app/boards/*`, `web/src/app/pages/*`.
