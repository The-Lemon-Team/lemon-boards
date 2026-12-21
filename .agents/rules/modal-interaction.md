# Правило модальных окон (Modal Dialogs)

Все модальные окна Lemon Boards следуют единому контракту закрытия и доступности.

## 1. Клик вне окна (backdrop / outside click)

- Закрытие по клику на подложку разрешено.
- Защита от случайного закрытия при выделении текста: проверяем, что **и `mousedown`,
  и `click`** произошли непосредственно на элементе подложки.
- Клик/скролл по полосе прокрутки подложки не должен закрывать модалку.

## 2. Escape

- `document:keydown.escape` закрывает активную модалку.
- Событие перехватывается (`stopPropagation`), чтобы не триггерить родительские слои.

## 3. Явные элементы управления

- Кнопка-крестик в заголовке с `aria-label="Закрыть"`.
- Кнопка «Отмена» в футере.
- Кнопка действия блокируется, пока идёт сохранение (`busy()`).

## 4. Сброс состояния

- При закрытии без сохранения локальные сигналы уничтожаются вместе с компонентом
  (`@if` в родителе), либо сбрасываются в исходное состояние.
- Во время активной отправки закрытие по Escape/backdrop блокируется.

## 5. Доступность

- `role="dialog"`, `aria-modal="true"`, `aria-labelledby="<id заголовка>"`.
- Внутренний контейнер останавливает всплытие кликов: `(click)="$event.stopPropagation()"`.
- Фокус на первом поле после открытия (где уместно).

## 6. Единая директива

```html
<div class="modal-backdrop" appModalOverlay (closed)="close()">
  <div
    class="modal-panel"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-title"
    (click)="$event.stopPropagation()"
  >
    ...
  </div>
</div>
```

`ModalOverlayDirective` (`src/app/core/modal-overlay.directive.ts`) реализует
mousedown+click guard и Escape; новые модалки не должны дублировать эту логику.
Если модалка использует нативный top-layer `<dialog>` (`showModal()`), она всё равно
обязана проверять mousedown+click на самом `<dialog>`, блокировать закрытие во время
сохранения (`busy`/`saving`) и иметь `role="dialog"`, `aria-modal="true"`, `aria-labelledby`.
