import { Directive, ElementRef, HostListener, inject, input } from '@angular/core';

/**
 * Converts vertical wheel motion and background pointer drags into smooth
 * horizontal panning on the Earth-path timeline track while respecting
 * inner vertically scrollable cards and interactive controls.
 */
@Directive({
  selector: '[appHorizontalScrollUx]',
  standalone: true,
})
export class HorizontalScrollUxDirective {
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly hscrollEnabled = input(true);

  private dragging = false;
  private moved = false;
  private startX = 0;
  private startScrollLeft = 0;

  @HostListener('wheel', ['$event'])
  onWheel(event: WheelEvent): void {
    if (!this.hscrollEnabled()) return;
    const host = this.hostRef.nativeElement;
    if (host.scrollWidth <= host.clientWidth) return;

    const target = event.target as HTMLElement | null;
    if (target && this.canConsumeVerticalWheel(target, host, event.deltaY)) {
      return;
    }

    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (delta === 0) return;

    event.preventDefault();
    host.scrollLeft += delta;
  }

  @HostListener('pointerdown', ['$event'])
  onPointerDown(event: PointerEvent): void {
    if (!this.hscrollEnabled() || event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [data-no-drag], .note-card')) {
      return;
    }
    const host = this.hostRef.nativeElement;
    if (host.scrollWidth <= host.clientWidth) return;

    this.dragging = true;
    this.moved = false;
    this.startX = event.clientX;
    this.startScrollLeft = host.scrollLeft;
    host.classList.add('is-hscroll-grabbing');
  }

  @HostListener('document:pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (!this.dragging) return;
    const dx = event.clientX - this.startX;
    if (Math.abs(dx) > 6) this.moved = true;
    this.hostRef.nativeElement.scrollLeft = this.startScrollLeft - dx;
  }

  @HostListener('document:pointerup')
  onPointerUp(): void {
    if (!this.dragging) return;
    this.dragging = false;
    const host = this.hostRef.nativeElement;
    host.classList.remove('is-hscroll-grabbing');
    if (this.moved) {
      const suppressClick = (clickEvent: MouseEvent) => {
        clickEvent.stopPropagation();
        clickEvent.preventDefault();
      };
      host.addEventListener('click', suppressClick, { capture: true, once: true });
      setTimeout(() => host.removeEventListener('click', suppressClick, { capture: true }), 80);
    }
  }

  private canConsumeVerticalWheel(target: HTMLElement, boundary: HTMLElement, deltaY: number): boolean {
    if (Math.abs(deltaY) < 0.5) return false;
    const card = target.closest('.note-card--bubble') as HTMLElement | null;
    if (!card || !boundary.contains(card)) return false;
    if (card.scrollHeight <= card.clientHeight + 2) return false;
    const atTop = card.scrollTop <= 1;
    const atBottom = card.scrollTop + card.clientHeight >= card.scrollHeight - 1;
    return (deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom);
  }
}
