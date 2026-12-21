import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  QuestDaySlot,
  QuestKind,
  QuestStepConfig,
  QuestTemplateView,
} from '@lemon/boards-sdk';
import { QuestsBoardStore } from './quests-board.store';

@Component({
  selector: 'app-quest-editor-modal',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialogEl
      class="q-native-dialog"
      [attr.data-board-dark]="isDark() ? 'true' : 'false'"
      (cancel)="onCancel($event)"
      (click)="onBackdropClick($event)"
    >
      <div
        class="q-modal-panel w-full max-w-md rounded-3xl p-4 shadow-2xl"
        (click)="$event.stopPropagation()"
      >
        <header class="flex items-center justify-between gap-2 pb-3">
          <h3 class="text-sm font-bold">
            {{ editing() ? 'Редактировать квест' : 'Новый квест' }}
          </h3>
          <button
            type="button"
            (click)="closeDialog()"
            class="q-chip-btn rounded-full px-2 py-0.5 text-xs"
            aria-label="Закрыть"
          >
            ✕
          </button>
        </header>

        <form class="space-y-3 text-xs" (ngSubmit)="submit()">
          @if (!editing()) {
            <div class="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                (click)="kind = 'ROUTINE'"
                class="q-chip-btn rounded-xl px-2 py-1.5 font-semibold transition"
                [class.q-tab--active]="kind === 'ROUTINE'"
              >
                ☀️ Рутина
              </button>
              <button
                type="button"
                (click)="kind = 'CHECKLIST'"
                class="q-chip-btn rounded-xl px-2 py-1.5 font-semibold transition"
                [class.q-tab--active]="kind === 'CHECKLIST'"
              >
                ✅ Чеклист
              </button>
              <button
                type="button"
                (click)="kind = 'HABIT_TREND'"
                class="q-chip-btn rounded-xl px-2 py-1.5 font-semibold transition"
                [class.q-tab--active]="kind === 'HABIT_TREND'"
              >
                🔥 Привычка
              </button>
            </div>
          }

          <div class="flex gap-2">
            <input
              type="text"
              [(ngModel)]="icon"
              name="icon"
              maxlength="4"
              aria-label="Иконка"
              class="q-input w-12 rounded-xl px-2 py-2 text-center text-base"
            />
            <input
              type="text"
              [(ngModel)]="title"
              name="title"
              placeholder="Название квеста…"
              class="q-input min-w-0 flex-1 rounded-xl px-3 py-2 text-xs font-semibold"
            />
          </div>

          @if (kind === 'ROUTINE') {
            <label class="block space-y-1">
              <span class="font-semibold opacity-75">Время дня</span>
              <select
                [(ngModel)]="daySlot"
                name="daySlot"
                class="q-input w-full rounded-xl px-3 py-2 text-xs"
              >
                <option value="MORNING">🌅 Утро</option>
                <option value="DAY">☀️ День</option>
                <option value="EVENING">🌙 Вечер</option>
                <option value="ANYTIME">✨ В любое время</option>
              </select>
            </label>
          }

          @if (kind === 'HABIT_TREND') {
            <label class="block space-y-1">
              <span class="font-semibold opacity-75">Мягкая цель (дней в неделю)</span>
              <input
                type="number"
                min="1"
                max="7"
                [(ngModel)]="weeklyTargetDays"
                name="weeklyTargetDays"
                class="q-input w-24 rounded-xl px-3 py-2 text-xs"
              />
            </label>
          }

          @if (kind === 'CHECKLIST') {
            <label class="block space-y-1">
              <span class="font-semibold opacity-75">Шаги (по одному на строку)</span>
              <textarea
                [(ngModel)]="stepsText"
                name="stepsText"
                rows="6"
                placeholder="Топик 1&#10;Топик 2&#10;Топик 3"
                class="q-input w-full rounded-xl p-2.5 text-xs"
              ></textarea>
            </label>
          }

          <div class="flex items-center justify-between pt-2">
            @if (editing(); as tpl) {
              <button
                type="button"
                [disabled]="saving()"
                (click)="remove(tpl.id)"
                class="rounded-full px-3 py-1.5 font-semibold text-rose-500 hover:bg-rose-500/15 disabled:opacity-40"
              >
                Удалить
              </button>
            } @else {
              <span></span>
            }
            <div class="flex gap-2">
              <button
                type="button"
                (click)="closeDialog()"
                class="q-chip-btn rounded-full px-3 py-1.5 font-semibold"
              >
                Отмена
              </button>
              <button
                type="submit"
                [disabled]="!title.trim() || saving()"
                class="rounded-full px-4 py-1.5 font-bold text-white disabled:opacity-40"
                [style.background]="'var(--board-accent, #7c3aed)'"
              >
                {{ saving() ? 'Сохраняем…' : 'Сохранить' }}
              </button>
            </div>
          </div>
        </form>
      </div>
    </dialog>
  `,
})
export class QuestEditorModalComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly store = inject(QuestsBoardStore);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogEl');

  readonly boardSlug = input.required<string>();
  readonly defaultKind = input<QuestKind>('ROUTINE');
  readonly editing = input<QuestTemplateView | null>(null);
  readonly closed = output<void>();

  readonly saving = signal(false);
  readonly isDark = signal(false);

  kind: QuestKind = 'ROUTINE';
  icon = '🎯';
  title = '';
  daySlot: QuestDaySlot = 'MORNING';
  weeklyTargetDays = 4;
  stepsText = '';

  ngOnInit(): void {
    this.isDark.set(Boolean(document.querySelector('[data-board-dark="true"]')));
    const tpl = this.editing();
    if (!tpl) {
      this.kind = this.defaultKind();
      this.icon = this.kind === 'CHECKLIST' ? '✅' : this.kind === 'HABIT_TREND' ? '🔥' : '☀️';
      return;
    }
    this.kind = tpl.kind;
    this.icon = tpl.icon || '🎯';
    this.title = tpl.title;
    this.daySlot = tpl.daySlot;
    this.weeklyTargetDays = tpl.weeklyTargetDays;
    this.stepsText = tpl.stepsConfig.map((s) => s.title).join('\n');
  }

  ngAfterViewInit(): void {
    const dlg = this.dialogRef()?.nativeElement;
    if (dlg && !dlg.open) {
      dlg.showModal();
    }
  }

  ngOnDestroy(): void {
    const dlg = this.dialogRef()?.nativeElement;
    if (dlg?.open) dlg.close();
  }

  onCancel(ev: Event): void {
    ev.preventDefault();
    this.closeDialog();
  }

  onBackdropClick(ev: MouseEvent): void {
    if (ev.target === this.dialogRef()?.nativeElement) {
      this.closeDialog();
    }
  }

  closeDialog(): void {
    const dlg = this.dialogRef()?.nativeElement;
    if (dlg?.open) dlg.close();
    this.closed.emit();
  }

  async submit(): Promise<void> {
    const cleanTitle = this.title.trim();
    if (!cleanTitle || this.saving()) return;

    const existing = this.editing();
    const stepsConfig: QuestStepConfig[] =
      this.kind === 'CHECKLIST'
        ? this.stepsText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .map((line, idx) => {
              const prev = existing?.stepsConfig.find((s) => s.title === line);
              return (
                prev ?? {
                  id: `step-${idx + 1}-${cleanTitle.slice(0, 6).replace(/\W+/g, '').toLowerCase() || 'x'}`,
                  title: line,
                  sortOrder: idx,
                  executionMode: 'MANUAL',
                }
              );
            })
        : [];

    this.saving.set(true);
    try {
      if (existing) {
        const ok = await this.store.updateTemplate(this.boardSlug(), existing.id, {
          title: cleanTitle,
          icon: this.icon || '🎯',
          daySlot: this.daySlot,
          weeklyTargetDays: this.weeklyTargetDays,
          ...(this.kind === 'CHECKLIST' ? { stepsConfig } : {}),
        });
        if (ok) this.closeDialog();
      } else {
        const ok = await this.store.createTemplate(this.boardSlug(), {
          kind: this.kind,
          title: cleanTitle,
          icon: this.icon || '🎯',
          daySlot: this.daySlot,
          weeklyTargetDays: this.weeklyTargetDays,
          ...(this.kind === 'CHECKLIST' ? { stepsConfig } : {}),
        });
        if (ok) this.closeDialog();
      }
    } finally {
      this.saving.set(false);
    }
  }

  async remove(id: string): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      await this.store.deleteTemplate(this.boardSlug(), id);
      this.closeDialog();
    } finally {
      this.saving.set(false);
    }
  }
}
