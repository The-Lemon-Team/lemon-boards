import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  CanvasViewportState,
  SmartGuideItem,
  computeCompassState,
  computeViewportBoardRect,
} from '../core/board-guides.utils';

const MINIMAP_MAX_W = 160;
const MINIMAP_MAX_H = 104;

@Component({
  selector: 'app-board-canvas-navigator',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-canvas-navigator.component.html',
})
export class BoardCanvasNavigatorComponent {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly mapCanvasRef = viewChild<ElementRef<HTMLElement>>('mapCanvasEl');

  readonly viewport = input.required<CanvasViewportState>();
  readonly items = input<readonly SmartGuideItem[]>([]);
  readonly showCompass = input(true);
  readonly showMinimap = input(true);

  readonly centerCanvas = output<void>();
  readonly panToPoint = output<{ x: number; y: number }>();

  readonly collapsed = signal(false);
  private readonly liveViewport = signal<CanvasViewportState | null>(null);
  private draggingMap = false;

  readonly activeViewport = computed(() => this.liveViewport() ?? this.viewport());
  readonly compass = computed(() => computeCompassState(this.activeViewport()));

  readonly mapScale = computed(() => {
    const vp = this.activeViewport();
    const bw = Math.max(1, vp.boardWidth);
    const bh = Math.max(1, vp.boardHeight);
    return Math.min(MINIMAP_MAX_W / bw, MINIMAP_MAX_H / bh);
  });

  readonly mapWidth = computed(() => Math.max(72, Math.round(this.activeViewport().boardWidth * this.mapScale())));
  readonly mapHeight = computed(() => Math.max(48, Math.round(this.activeViewport().boardHeight * this.mapScale())));

  readonly viewportBox = computed(() => {
    const vp = this.activeViewport();
    const rect = computeViewportBoardRect(vp);
    const s = this.mapScale();
    const mw = this.mapWidth();
    const mh = this.mapHeight();
    const rawLeft = rect.left * s;
    const rawTop = rect.top * s;
    const rawW = rect.width * s;
    const rawH = rect.height * s;
    const left = Math.max(0, Math.min(mw - 8, rawLeft));
    const top = Math.max(0, Math.min(mh - 8, rawTop));
    const right = Math.max(left + 8, Math.min(mw, rawLeft + rawW));
    const bottom = Math.max(top + 8, Math.min(mh, rawTop + rawH));
    return {
      left: Math.round(left),
      top: Math.round(top),
      width: Math.round(right - left),
      height: Math.round(bottom - top),
    };
  });

  readonly minimapNodes = computed(() => {
    const s = this.mapScale();
    const mw = this.mapWidth();
    const mh = this.mapHeight();
    return this.items().map((item) => {
      const w = Math.max(item.kind === 'widget' ? 7 : 5, Math.round(item.width * s));
      const h = Math.max(item.kind === 'widget' ? 6 : 4, Math.round(item.height * s));
      const left = Math.max(1, Math.min(mw - w - 1, Math.round((item.x - item.width / 2) * s)));
      const top = Math.max(1, Math.min(mh - h - 1, Math.round((item.y - item.height) * s)));
      return {
        id: item.id,
        left,
        top,
        width: w,
        height: h,
        isWidget: item.kind === 'widget',
        accent: item.accent ?? null,
      };
    });
  });

  syncViewport(state: CanvasViewportState): void {
    this.liveViewport.set(state);
    this.cdr.detectChanges();
  }

  toggleCollapsed(): void {
    this.collapsed.update((v) => !v);
  }

  onMapPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const el = this.mapCanvasRef()?.nativeElement;
    if (!el) return;
    this.draggingMap = true;
    try {
      el.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events.
    }
    this.emitPointFromClient(event.clientX, event.clientY, el);
  }

  onMapPointerMove(event: PointerEvent): void {
    if (!this.draggingMap) return;
    const el = this.mapCanvasRef()?.nativeElement;
    if (!el) return;
    this.emitPointFromClient(event.clientX, event.clientY, el);
  }

  onMapPointerUp(event: PointerEvent): void {
    if (!this.draggingMap) return;
    this.draggingMap = false;
    const el = this.mapCanvasRef()?.nativeElement;
    try {
      if (el?.hasPointerCapture(event.pointerId)) {
        el.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore if already released.
    }
  }

  private emitPointFromClient(clientX: number, clientY: number, el: HTMLElement): void {
    const rect = el.getBoundingClientRect();
    const vp = this.activeViewport();
    const relX = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const relY = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    this.panToPoint.emit({
      x: Math.round(relX * vp.boardWidth),
      y: Math.round(relY * vp.boardHeight),
    });
  }
}
