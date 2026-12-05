import { Directive, EventEmitter, Output } from '@angular/core';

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
export class ModalOverlayDirective {
  @Output() closed = new EventEmitter<void>();
  private downOnBackdrop = false;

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
