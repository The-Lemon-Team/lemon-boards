import { Injectable, computed, signal } from '@angular/core';
import {
  CanvasGuidePreset,
  CanvasGuidesSettings,
  DEFAULT_CANVAS_GUIDES_SETTINGS,
  normalizeGuideSettings,
} from './board-guides.utils';

const STORAGE_KEY = 'lemon-boards:canvas-guides:v1';

/**
 * Shared local preference store for canvas orientation guides, smart-snap,
 * edge dot fade, compass beacon, and interactive minimap.
 */
@Injectable({ providedIn: 'root' })
export class CanvasGuidesPrefsService {
  private readonly state = signal<CanvasGuidesSettings>(this.readInitial());

  readonly settings = this.state.asReadonly();
  readonly preset = computed(() => this.state().preset);
  readonly smartGuides = computed(() => this.state().smartGuides);
  readonly edgeFade = computed(() => this.state().edgeFade);
  readonly compass = computed(() => this.state().compass);
  readonly minimap = computed(() => this.state().minimap);

  setPreset(preset: CanvasGuidePreset): void {
    this.patch({ preset });
  }

  toggleSmartGuides(): void {
    this.patch({ smartGuides: !this.state().smartGuides });
  }

  toggleEdgeFade(): void {
    this.patch({ edgeFade: !this.state().edgeFade });
  }

  toggleCompass(): void {
    this.patch({ compass: !this.state().compass });
  }

  toggleMinimap(): void {
    this.patch({ minimap: !this.state().minimap });
  }

  resetDefaults(): void {
    this.state.set({ ...DEFAULT_CANVAS_GUIDES_SETTINGS });
    this.persist();
  }

  private patch(partial: Partial<CanvasGuidesSettings>): void {
    this.state.update((prev) => ({ ...prev, ...partial }));
    this.persist();
  }

  private readInitial(): CanvasGuidesSettings {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_CANVAS_GUIDES_SETTINGS };
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CANVAS_GUIDES_SETTINGS };
      return normalizeGuideSettings(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_CANVAS_GUIDES_SETTINGS };
    }
  }

  private persist(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state()));
    } catch {
      // Ignore storage quota or private mode restrictions.
    }
  }
}
