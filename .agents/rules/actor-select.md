# Правило выбора персонажей (Actor Select)

Во всех формах, фильтрах, модалках, поповерах и панелях Lemon Boards для выбора
персонажа (`BoardActor` — автор заметки/записи, фильтр по персонажу, персонаж по
умолчанию, выбор персонажа для лайка) **запрещено** использовать нативный `<select>`.

Всегда используйте уже готовый кастомный селект из `@lemon/universe-ui` —
`CloudThemedSelectComponent` (`<lemon-themed-select>`).

## 1. Почему единый селект

- Показывает канонический аватар персонажа (`lemon-actor-avatar`: SVG-иконку или
  `avatarImageUrl`), имя и подпись/роль (`title`).
- Имеет встроенный поиск по имени и описанию (`[searchable]="true"`), что критично
  для полного ростера Lemon Heroes (24+ персонажей).
- Поддерживает клавиатурную навигацию (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`),
  очистку выбора (`[clearable]="true"`), светлую и тёмную темы через общие
  CSS-переменные `--lemon-*`.

## 2. Базовое использование

```ts
import { CloudSelectOption, CloudThemedSelectComponent } from '@lemon/universe-ui';
```

Маппинг `BoardActor` в `CloudSelectOption<string>`:

```ts
readonly actorOptions = computed<CloudSelectOption<string>[]>(() =>
  this.actors().map((actor) => ({
    value: actor.id,
    label: actor.name,
    subtitle: actor.title || undefined,
    avatarIcon: actor.avatarIcon || 'alexey',
    imageUrl: actor.avatarImageUrl ?? null,
  })),
);
```

В шаблоне:

```html
<lemon-themed-select
  [options]="actorOptions()"
  [value]="actorId()"
  [searchable]="true"
  searchPlaceholder="Найти персонажа…"
  [compact]="true"
  placement="down"
  panelWidthClass="w-72"
  ariaLabel="Персонаж"
  (valueChange)="onActorSelect($event)"
/>
```

Эталон использования в экосистеме: `ChatComposerComponent` (`@lemon/universe-ui`,
используется в `board-chat-dock.component.html`).

## 3. Необязательный выбор и фильтры

Если селект допускает пустое значение («Все персонажи», «Без персонажа»,
«Выбирать при каждой заметке»):

- либо передайте `[clearable]="true"` и `[clearValue]="null"` (или `""`) с
  понятным `[placeholder]`, например `placeholder="Все персонажи"`;
- либо добавьте первую опцию с `value: ''` (или `null`), `label` и `emoji`
  (например, `'✨'` или `'👥'`).

## 4. Вёрстка и слои

- Не оборачивайте триггер в контейнер с `overflow: hidden` без необходимости —
  выпадающий список `.ls-panel` позиционируется абсолютно относительно `.ls-root`.
- В нижних доках и футерах используйте `placement="up"`, у правого края экрана —
  `align="right"`.
- Для компактных панелей и карточек передавайте `[compact]="true"`; для тёмной
  темы убедитесь, что родитель наследует `--lemon-tile-*` / `--lemon-control-*`
  (см. `.board-chat-vars` в `web/src/styles.css`).

## 5. Чек-лист при добавлении или правке выбора персонажа

- [ ] В шаблоне нет `<select>` для выбора `actor` / `actorId`.
- [ ] Используется `CloudThemedSelectComponent` (`<lemon-themed-select>`).
- [ ] Переданы `avatarIcon` и `imageUrl` из `BoardActor`, включён `[searchable]="true"`.
- [ ] Проверены `placement` (`up`/`down`) и `align` (`left`/`right`), панель списка не обрезается.
