import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { SimpleBoardTab } from '@lemon/boards-sdk';

const SIMPLE_BOARD_ICONS = ['📌', '🏆', '💡', '🔥', '📚', '✅', '🎵', '🖼️', '⭐'];

/**
 * Header switcher for Simple Board sub-boards (`Основная`, `Топ идей`, etc.).
 */
@Component({
  selector: 'app-board-subboards-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-subboards-bar.component.html',
})
export class BoardSubboardsBarComponent {
  readonly tabs = input<SimpleBoardTab[]>([]);
  readonly activeId = input<string | null>('main');
  readonly showAllOption = input(false);
  readonly allCount = input(0);
  readonly canManage = input(false);

  readonly selectAll = output<void>();
  readonly selectTab = output<string>();
  readonly createTab = output<{ title: string; icon: string }>();
  readonly renameTab = output<{ id: string; title: string; icon: string }>();
  readonly deleteTab = output<string>();

  readonly formMode = signal<'create' | 'rename' | null>(null);
  readonly draftTitle = signal('');
  readonly draftIcon = signal('📌');
  readonly iconChoices = SIMPLE_BOARD_ICONS;

  readonly activeTab = computed(() => {
    const id = this.activeId();
    if (!id) return null;
    return this.tabs().find((t) => t.id === id) ?? (this.showAllOption() ? null : this.tabs()[0] ?? null);
  });

  openCreate(): void {
    this.draftTitle.set('');
    this.draftIcon.set('📌');
    this.formMode.set('create');
  }

  openRename(): void {
    const tab = this.activeTab();
    if (!tab) return;
    this.draftTitle.set(tab.title);
    this.draftIcon.set(tab.icon || '📌');
    this.formMode.set('rename');
  }

  submit(): void {
    const title = this.draftTitle().trim();
    if (!title) return;
    if (this.formMode() === 'rename') {
      const tab = this.activeTab();
      if (tab) this.renameTab.emit({ id: tab.id, title, icon: this.draftIcon() });
    } else {
      this.createTab.emit({ title, icon: this.draftIcon() });
    }
    this.formMode.set(null);
  }
}
