# Архитектура Angular-компонентов: SOLID, внешние шаблоны и лимиты размера

Стандарт обязателен для всех компонентов Lemon Boards. Его цель — не допускать
«God-объектов» на 1000+ строк и держать логику отдельно от разметки.

## 1. Внешние шаблоны

- Все компоненты используют `templateUrl: './name.component.html'`.
- Инлайн-шаблон допустим только для тривиальных обёрток (< 15 строк разметки),
  например `TodoProgressComponent` и `ToastHostComponent`.
- Стили — Tailwind + глобальные классы из `src/styles.css`; локальные стили
  держим до 50 строк.

## 2. Лимиты размера

| Файл | Рекомендуется | Soft limit | Hard limit |
| :--- | :--- | :--- | :--- |
| `.component.ts` | 50–200 | 250 | 350 |
| `.component.html` | 30–150 | 200 | 300 |
| `.component.css` | 0–50 | 80 | 120 |

Если лимит превышен — выносите состояние в `*Store`/`*Service`, чистые функции в
`*.utils.ts`, повторяющиеся преобразования в `Pipe`, а части разметки — в дочерние
presentational-компоненты.

## 3. SOLID

- **S**: компонент только рендерит и делегирует события. HTTP — в `BoardsApiService`,
  состояние доски — в `BoardWorkspaceStore`, геометрия и приватность — в `@lemon/boards-sdk`.
- **O**: расширение через `input()`/`output()`, `ng-content`, директивы поведения
  (`appBoardDrag`, `appModalOverlay`), а не через десяток boolean-флагов.
- **L**: одинаковый контракт у карточек/медиа-компонентов, предсказуемое поведение при
  пустых данных (`[]`, `null`).
- **I**: компоненты получают только нужные поля (`note`, `stats`, `filters`, `zoom`).
- **D**: зависимости только через `inject()`, без `new Service()` внутри компонентов.

## 4. Smart / Presentational

- **Smart**: `BoardsDirectoryPage`, `BoardWorkspacePage`. Инжектят store/API, читают
  роут, открывают модалки.
- **Presentational**: canvas, note card, toolbar, topbar, tray, player, composer.
  Общаются только через `input()` / `output()`.

## 5. Angular 18

- `standalone: true`, `ChangeDetectionStrategy.OnPush`.
- `input()`, `input.required()`, `output()`, `model()`, `computed()`, `signal()`.
- `@if`, `@else`, `@for (item of items; track item.id)`, `@switch`, `@empty`.
- Запрещены `*ngIf`, `*ngFor`, `*ngSwitch` в новом коде.

## 6. Чек-лист

- [ ] Шаблон вынесен в `.html` (или компонент < 15 строк).
- [ ] `.ts` ≤ 250 строк, `.html` ≤ 200 строк.
- [ ] OnPush и сигнальные inputs/outputs.
- [ ] Нет HTTP/WebSocket/сложной математики в компоненте.
- [ ] Модалки используют `ModalOverlayDirective` и правило `modal-interaction.md`.
