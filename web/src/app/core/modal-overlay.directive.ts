import { Directive, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import { isBoardPerfEnabled, perfCount, perfRecordDuration } from './board-perf-monitor.service';

/**
 * Shared modal backdrop contract: Escape closes, backdrop closes only when both
 * mousedown and click originated on the backdrop itself.
 */
@Directive({
  selector: '[appModalOverlay]',
  standalone: true,
  host: {
    '(mousedown)': 'onMouseDown($event)',
    '(click)': 'onClick($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class ModalOverlayDirective implements OnInit, OnDestroy {
  @Output() closed = new EventEmitter<void>();
  private downOnBackdrop = false;
  private openRaf = 0;

  ngOnInit(): void {
    if (!isBoardPerfEnabled()) return;
    const t0 = performance.now();
    perfCount('modal.open');
    if (typeof requestAnimationFrame !== 'undefined') {
      this.openRaf = requestAnimationFrame(() => {
        this.openRaf = 0;
        perfRecordDuration('modal.openToPaint', performance.now() - t0);
      });
    }
  }

  ngOnDestroy(): void {
    if (this.openRaf && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.openRaf);
      this.openRaf = 0;
    }
    if (isBoardPerfEnabled()) perfCount('modal.close');
  }

  onMouseDown(event: MouseEvent): void {
    this.downOnBackdrop = event.target === event.currentTarget;
  }

  onClick(event: MouseEvent): void {
    const shouldClose = this.downOnBackdrop && event.target === event.currentTarget;
    this.downOnBackdrop = false;
    if (shouldClose) this.closed.emit();
  }

  onEscape(): void {
    this.closed.emit();
  }
}
