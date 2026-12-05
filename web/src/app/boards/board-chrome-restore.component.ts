import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, inject, output } from '@angular/core';

/**
 * The only control left on the canvas while the whole workspace chrome
 * (header, search, rails, chat) is hidden in "clean canvas" mode.
 */
@Component({
  selector: 'app-board-chrome-restore',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-chrome-restore.component.html',
})
export class BoardChromeRestoreComponent implements AfterViewInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly restore = output<void>();

  ngAfterViewInit(): void {
    // Hiding the chrome removes the focused header button: keep keyboard users in the workspace.
    this.host.nativeElement.querySelector('button')?.focus({ preventScroll: true });
  }
}
