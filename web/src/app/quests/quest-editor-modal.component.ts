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
  templateUrl: './quest-editor-modal.component.html',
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
  private backdropMouseDown = false;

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
    if (!this.saving()) this.closeDialog();
  }

  onBackdropMouseDown(ev: MouseEvent): void {
    this.backdropMouseDown = ev.target === this.dialogRef()?.nativeElement;
  }

  onBackdropClick(ev: MouseEvent): void {
    const startedOnBackdrop = this.backdropMouseDown;
    this.backdropMouseDown = false;
    if (startedOnBackdrop && ev.target === this.dialogRef()?.nativeElement && !this.saving()) {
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
