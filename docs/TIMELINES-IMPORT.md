# Timeline Board — топорная интеграция (v3)

> Решение: проекты похожи и в будущем объединятся, поэтому сейчас не строим
> «правильную» двустороннюю синхронизацию, а делаем минимальный рабочий срез:
> доска-дневник, созданная по ссылке, читающая TimeLines, с локальной репликой.
> Статус: v1 реализован (см. §12 ARCHITECTURE.md).

## 1. Что делаем и что не делаем

**Делаем (v1):**

- вид доски `TIMELINE` («Timeline Board»), создаётся вставкой ссылки на TimeLine;
- одна доска = один TimeLine, связь 1:1;
- перенос всей истории при создании (бэкфилл), затем инкрементальный pull за 30 дней;
- читающая вертикальная лента-дневник: группировка по дням, чип источника, локальные пины;
- «Убрать из дневника» / «Вернуть» (локальное скрытие, не удаление);
- наследование приватности и `allowAgents` от источника + проверка на каждом синке;
- автосинк при открытии доски и кнопка «Обновить».

**Не делаем (осознанно отложено):**

- запись из Boards в TimeLines (push) и любые конфликты правок (`DIVERGED`);
- автоматическое определение удалений в TimeLines (`MISSING`);
- курсор синхронизации, точный инкремент по `updated_at`;
- карта, `placed_at`, «закрепить на карте» для `TIMELINE`-доски;
- массовый перенос, MCP-инструменты, polling, пагинация ленты;
- вторая таблица соответствий, `external_key`, `sync_state`.

## 2. Что всё-таки сохраняем

Даже «топорная» версия обязана переживать повторный запуск, иначе это не интеграция:

- **Идентичность записи.** `source_note_id` (id записи TimeLines) + уникальный индекс
  `(board_id, source_note_id)`. Бэкфилл и синк идемпотентны: повторный прогон не создаёт дублей.
- **Ссылка 1:1 на доске.** `timelines_board_id/slug/url` + `timelines_link`.
- **Приватность.** Публичная доска не может быть привязана к приватному TimeLine.
- **Снимок записи.** Контент, автор, теги, медиа лежат локально — лента работает,
  когда TimeLines лежит.

Всё остальное — потом. Если проекты объединят, эти поля (`source_note_id`, `occurred_at`)
станут естественной частью объединённой модели, а не мусором.

## 3. Модель данных

### 3.1 `boards`

```sql
ALTER TABLE boards ADD COLUMN IF NOT EXISTS board_kind TEXT NOT NULL DEFAULT 'CANVAS'; -- CANVAS | TIMELINE
ALTER TABLE boards ADD COLUMN IF NOT EXISTS timelines_link TEXT;         -- ссылка, как ввёл пользователь
ALTER TABLE boards ADD COLUMN IF NOT EXISTS timelines_synced_at TIMESTAMPTZ;
ALTER TABLE boards ADD COLUMN IF NOT EXISTS timelines_backfilled_at TIMESTAMPTZ;
ALTER TABLE boards ADD COLUMN IF NOT EXISTS timelines_sync_error TEXT;
```

`timelines_board_id/slug/url` уже есть — используем их как ссылку на источник.
`timelines_enabled` не включаем для `TIMELINE`: иначе `ensureTimelinesLink()` создаст
встречную `boards-<slug>` и начнёт пушить записи обратно.

### 3.2 `board_notes`

```sql
ALTER TABLE board_notes ADD COLUMN IF NOT EXISTS source_note_id TEXT;
ALTER TABLE board_notes ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ;
ALTER TABLE board_notes ADD COLUMN IF NOT EXISTS source_synced_at TIMESTAMPTZ;
ALTER TABLE board_notes ADD COLUMN IF NOT EXISTS source_payload JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE board_notes ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS ux_board_notes_source
  ON board_notes(board_id, source_note_id) WHERE source_note_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_board_notes_occurred
  ON board_notes(board_id, occurred_at);
```

Пять колонок, и всё:

| Колонка | Зачем |
| :--- | :--- |
| `source_note_id` | идентичность и идемпотентность; `NULL` = нативная заметка |
| `occurred_at` | когда произошла запись (`dateKey + time` → `+03:00`), сортировка ленты |
| `source_synced_at` | когда последний раз видели запись в источнике |
| `source_payload` | `title`, `type`, `subActor`, `replyTo`, `crossRefs` — то, что не влезло в колонки |
| `hidden_at` | «убрать из дневника» без физического удаления |

`origin` и `isEditable` не храним — выводим из `source_note_id IS NOT NULL`.
`source_hash` не храним: сравнение делаем в `INSERT … ON CONFLICT … DO UPDATE … WHERE`,
чтобы не переписывать неизменившиеся строки (и не дёргать `updated_at`).

### 3.3 Контракты

```ts
export type BoardKind = 'CANVAS' | 'TIMELINE';

export interface BoardNoteSource {
  system: 'timelines';
  noteId: string;
  title: string | null;
  type: string | null;   // thought | action
  url: string | null;    // /timelines/<slug>
}

export interface BoardNoteView {
  // …существующие поля…
  origin: 'NATIVE' | 'TIMELINES';
  source: BoardNoteSource | null;
  occurredAt: string | null;
  isEditable: boolean;   // false для импортированных
}

export interface BoardView {
  // …существующие поля…
  boardKind: BoardKind;
  timelinesLink: string | null;
  timelinesSyncedAt: string | null;
  timelinesSyncError: string | null;
}
```

`boardIntegrationMode()` для `TIMELINE` возвращает `'TIMELINES'` — иначе Panel1 покажет `NONE`.

## 4. Создание доски по ссылке

`POST /api/boards/from-timelines { link, title? }`:

1. Разобрать ссылку: `…/timelines/<slug>`, `…/api/timelines/boards/<ref>` или голый `<ref>`.
2. Резолв `GET {LEMON_TIMELINES_URL}/api/timelines/boards/:ref` **от имени вызывающего**.
   Не нашли / нет доступа → `400`, доска не создаётся.
3. Создать доску: `board_kind='TIMELINE'`, `title` из источника (или переданный),
   `slug = tl-<sourceSlug>` с дедупликацией, `privacy` и `allow_agents` — от источника,
   `default_view='feed'`, владелец — вызывающий, он же `OWNER` в участниках.
4. Бэкфилл всей истории страницами по 200 (`order=chronological`), upsert по
   `(board_id, source_note_id)`.
5. Успех → `timelines_backfilled_at`, `timelines_synced_at`. Ошибка → доска остаётся,
   `timelines_sync_error`, повтор кнопкой «Синхронизировать».

Локальная среда, поэтому ссылку не ограничиваем по хосту — просто резолвим как есть.

## 5. Синхронизация

`POST /api/boards/:slug/timelines/sync` (владелец/редактор):

1. Проверить, что доска `TIMELINE` и привязана.
2. Проверить приватность: `PRIVATE` источник + `PUBLIC` доска → `403`.
3. Период:
   - `timelines_backfilled_at IS NULL` → вся история;
   - иначе → последние 30 дней (`fromDate = today − 30`).
4. Страницы по 200 до конца; для каждой записи upsert:
   - `INSERT` с провизорными `x/y` (`clampNotePosition`), `style` `MESSAGE`/`STICKY`
     по `type`, `is_pinned=FALSE`, `placed_at` не используем;
   - `ON CONFLICT (board_id, source_note_id) DO UPDATE` только зеркальных полей
     и только если они реально изменились (`IS DISTINCT FROM`).
   `hidden_at`, `is_pinned`, `x/y`, `style` синк не трогает.
5. `timelines_synced_at = NOW()`, ошибка обнуляется; отчёт
   `{ imported, updated, skipped, errors[] }`.

Удаления не отслеживаем: запись, удалённая в TimeLines, останется в ленте до ручного
«Убрать». Это принятая цена v1. Escape hatch — кнопка «↺ Вся история» (`?full=true`): сбрасывает
`timelines_backfilled_at` и перечитывает историю (обновит правки старше 30 дней).

Конкурентность: отдельного лока нет — параллельные прогоны безопасны благодаря уникальному
индексу `(board_id, source_note_id)` и upsert; дублей не будет, лишний прогон просто
обновит те же строки.

Автосинк: страница после загрузки дергает sync, если `timelines_synced_at` старше 60 секунд.

## 6. Лента

- Порядок по `occurred_at` по возрастанию; `hidden_at IS NULL`.
- Группировка по дням: `Сегодня / Вчера / 5 декабря`, счётчик за день.
- Одна колонка, ось слева; текущее чередование left/right остаётся для `CANVAS`.
- Карточка: заголовок, `HH:mm`, аватар + `subActor`, чип `TimeLines · <slug>`,
  теги, медиа; редактирование недоступно.
- Пин — локальный, разрешён (это личный слой, не контент).
- «Убрать из дневника» → `hidden_at`; вернуть — из фильтра «Скрытые».
- Шапка: ссылка на источник, «синхронизировано N назад», «Обновить».
- Скрыто: карта, макросы, композер, чат-док.

## 7. API

| Метод | Эндпоинт | Назначение |
| :--- | :--- | :--- |
| `POST` | `/api/boards/from-timelines` | создать `TIMELINE`-доску по ссылке + бэкфилл |
| `POST` | `/api/boards/:slug/timelines/sync` | pull (30 дней) / полная сверка `?full=true`, отчёт |
| `PATCH` | `/api/notes/:id/hidden` | скрыть/вернуть импортированную запись |
| `PATCH` | `/api/notes/:id/pin` | уже есть, работает и для импортированных |

`DELETE /api/notes/:id` для импортированной записи → `hidden_at` (не физическое удаление).
`PATCH /api/notes/:id` для импортированной → `403` (read-only).

## 8. Принятые ограничения v1

| Ограничение | Последствие |
| :--- | :--- |
| Нет push | написать в дневник из Boards нельзя — только читать |
| Нет отслеживания удалений | удалённая в TimeLines запись остаётся, пока не уберёшь вручную |
| Окно 30 дней | правки записей старше 30 дней не подтянутся, пока не нажать «↺ Вся история» |
| Нет `updated_at` в TimeLines | инкремент по окну; для объёма хватит |
| Нет карты | `TIMELINE`-доска — только лента |
| Нет пагинации | лента грузит всё; при тысячах записей понадобится |

## 9. Этапы реализации

1. **Схема и контракты** — DDL, `BoardKind`, `BoardNoteSource`, `occurredAt`, `isEditable`,
   `boardIntegrationMode('TIMELINE')`, маппинг, тесты SDK.
2. **Создание по ссылке + бэкфилл** — резолв, создание доски, перенос истории, отчёт.
3. **Читающая лента** — группировка по дням, карточка источника, read-only, скрытие/вернуть,
   шапка со статусом, автосинк.
4. **Инкрементальный sync** — окно 30 дней, upsert с `IS DISTINCT FROM`, ошибки, «↺ Вся история».

## 10. Мостик к объединению

Совпадает уже сейчас: модель заметки (автор-снимок, теги, медиа, приватность, роли,
`allowAgents`), лента, композер, `@lemon/universe-ui`. Не совпадает: координаты и размещение,
todo-прогресс, календарь, макросы.

Поэтому `TIMELINE`-доска сознательно не тащит координаты: когда проекты объединят,
лента станет общим представлением, `occurred_at` — общим полем, а `source_note_id`
исчезнет вместе с границей синхронизации.

## 11. Что реально сделано (v1)

- `board_kind` + `POST /api/boards/from-timelines` + `POST /api/boards/:slug/timelines/sync`;
  бэкфилл на 60 реальных записях `coding-sessions` прошёл, повторный sync — 0/0/60.
- SDK: `BoardKind`, `BoardNoteSource`, `origin`/`occurredAt`/`isEditable`/`hiddenAt`,
  `parseTimelinesBoardRef`; `boardIntegrationMode({ boardKind: 'TIMELINE' }) → 'TIMELINES'`.
- UI: кнопка «🕘 Timeline Board» в каталоге → модалка со ссылкой → дневник
  (`timeline-board-view`), группировка по дням, поиск, чип источника, скрытые записи.
- Автосинк при открытии доски, если последний sync старше 60 секунд.
- Отличия от проекта: настройки/перепривязка в UI не сделаны; `source.url` хранится
  в `source_payload`; скрытие/возврат сделаны через `PATCH /notes/:id/hidden`.
- Проверка: `sdk:test` (13), `api:test` (10 сценариев в двух файлах, файлы идут
  последовательно), `api:build`, `web:build`; дневник отрендерен headless-браузером
  на реальной доске.
