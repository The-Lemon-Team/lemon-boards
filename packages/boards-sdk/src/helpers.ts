import {
  AccentColor,
  BoardAccessContext,
  BoardAttachmentItem,
  BoardDesktopConfig,
  BoardDesktopWidget,
  BoardDesktopWidgetKind,
  BoardFilterPreset,
  BoardFilterPresetCriteria,
  BoardIntegrationMode,
  BoardKind,
  BoardMemberPermission,
  BoardMemberRole,
  BoardMode,
  BoardNoteMedia,
  BoardNoteSort,
  BoardPrivacy,
  BoardPrivacySubject,
  BoardSemanticKind,
  BoardStyleConfig,
  BoardThemePreset,
  BoardTodoItem,
  BoardTodoStats,
  NoteGeoLocation,
  NoteLikeCadence,
  NoteMediaKind,
  NoteSemanticType,
  NoteStyle,
  ProfileType,
  SimpleBoardPlacement,
  SimpleBoardTab,
  TimelineAppearanceConfig,
  TodoPriority,
  TowerElement,
  WorkstationUser,
} from './types';

/* ───────────────────────────── Geometry ───────────────────────────── */

export const BOARD_LIMITS = {
  minWidth: 720,
  maxWidth: 8192,
  minHeight: 480,
  maxHeight: 5120,
  defaultWidth: 1920,
  defaultHeight: 1080,
  /** Free space kept between a note anchor and the canvas edge. */
  marginX: 28,
  marginY: 28,
  /** Extra room below the anchor for the decorative pin stem. */
  pinStem: 22,
  minNoteWidth: 220,
  maxNoteWidth: 420,
  defaultNoteWidth: 280,
} as const;

export const BOARD_CANVAS_SIZE_PRESETS = [
  { id: 'standard', label: 'Стандарт', width: 1920, height: 1080 },
  { id: 'spacious', label: 'Просторный', width: 3200, height: 2000 },
  { id: 'large', label: 'Большой Miro', width: 4800, height: 3200 },
  { id: 'mega', label: 'Мега-холст', width: 6400, height: 4000 },
] as const;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(value, max));
}

export interface ClampNotePositionInput {
  x: number;
  y: number;
  boardWidth: number;
  boardHeight: number;
  noteWidth?: number;
}

/**
 * Clamps a note anchor into the bounded canvas. `x` is the horizontal pin point,
 * `y` is the pin tip; the card itself is drawn upward with translate(-50%, -100%).
 */
export function clampNotePosition(input: ClampNotePositionInput): { x: number; y: number } {
  const width = clamp(input.boardWidth, BOARD_LIMITS.minWidth, BOARD_LIMITS.maxWidth);
  const height = clamp(input.boardHeight, BOARD_LIMITS.minHeight, BOARD_LIMITS.maxHeight);
  const noteWidth = clamp(
    input.noteWidth ?? BOARD_LIMITS.defaultNoteWidth,
    BOARD_LIMITS.minNoteWidth,
    BOARD_LIMITS.maxNoteWidth,
  );
  const half = noteWidth / 2;
  const x = clamp(input.x, Math.max(BOARD_LIMITS.marginX, half), width - Math.max(BOARD_LIMITS.marginX, half));
  const y = clamp(input.y, BOARD_LIMITS.marginY + 80, height - BOARD_LIMITS.marginY - BOARD_LIMITS.pinStem);
  return { x: round(x), y: round(y) };
}

export function round(value: number, precision = 1): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

export function clampBoardSize(width?: number, height?: number): { width: number; height: number } {
  return {
    width: Math.round(clamp(width ?? BOARD_LIMITS.defaultWidth, BOARD_LIMITS.minWidth, BOARD_LIMITS.maxWidth)),
    height: Math.round(clamp(height ?? BOARD_LIMITS.defaultHeight, BOARD_LIMITS.minHeight, BOARD_LIMITS.maxHeight)),
  };
}

export function nextZIndex(notes: Array<{ zIndex: number }>): number {
  return notes.reduce((max, note) => Math.max(max, note.zIndex), 0) + 1;
}

/* ─────────────────────────────── Slugs ─────────────────────────────── */

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
};

export function normalizeBoardSlug(input: string): string {
  const raw = (input || '').trim().toLowerCase();
  const transliterated = raw
    .split('')
    .map((char) => TRANSLIT[char] ?? char)
    .join('');
  const slug = transliterated
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return slug || 'board';
}

export const BOARD_FOLDER_ICON_PRESETS: readonly string[] = [
  '📁', '🚀', '🎨', '💡', '📚', '🏠', '🛠️', '🎮', '🌿', '⭐', '💼', '🧪',
];

export const BOARD_FOLDER_COLOR_PRESETS: readonly string[] = [
  '#7c3aed', '#2481cc', '#059669', '#d97706', '#e11d48', '#0891b2', '#65a30d', '#9333ea',
];

export function normalizeFolderSlug(input: string): string {
  const slug = normalizeBoardSlug(input);
  return slug === 'board' ? 'folder' : slug;
}

export function normalizeFolderIcon(raw?: string | null): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  return clean ? Array.from(clean).slice(0, 4).join('') : '📁';
}

export function normalizeFolderColor(raw?: string | null): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  return /^#[0-9a-f]{3,8}$/i.test(clean) ? clean : '#7c3aed';
}

export function withSlugSuffix(slug: string, index: number): string {
  if (index <= 1) return slug;
  const suffix = `-${index}`;
  return `${slug.slice(0, 48 - suffix.length)}${suffix}`;
}

/* ────────────────────────── Normalization ────────────────────────── */

export function normalizeWorkstationUser(raw?: string | null): WorkstationUser | null {
  if (!raw) return null;
  const cleaned = String(raw).toUpperCase().replace(/[\s_-]/g, '');
  if (cleaned === 'ПК1' || cleaned === 'PC1' || cleaned === '1') return 'ПК-1';
  if (cleaned === 'ПК2' || cleaned === 'PC2' || cleaned === '2') return 'ПК-2';
  if (cleaned === 'ПК3' || cleaned === 'PC3' || cleaned === '3') return 'ПК-3';
  return null;
}

export const WORKSTATIONS: readonly WorkstationUser[] = ['ПК-1', 'ПК-2', 'ПК-3'];

export const WORKSTATION_META: Record<WorkstationUser, { label: string; hint: string; icon: string }> = {
  'ПК-1': { label: 'ПК-1', hint: 'Основная рабочая станция', icon: '🖥️' },
  'ПК-2': { label: 'ПК-2', hint: 'Вторая станция / дизайн', icon: '🎨' },
  'ПК-3': { label: 'ПК-3', hint: 'Третья станция / верификация', icon: '🧪' },
};

export function normalizeTags(raw?: string[] | string | null): string[] {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : String(raw).split(',');
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    const tag = String(item).trim().replace(/^#+/, '').replace(/\s+/g, ' ').slice(0, 32);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length >= 12) break;
  }
  return result;
}

export function normalizePrivacy(raw?: string | null): BoardPrivacy {
  return String(raw ?? '').toUpperCase() === 'PUBLIC' ? 'PUBLIC' : 'PRIVATE';
}

export function normalizeProfileType(raw?: string | null): ProfileType {
  const value = String(raw ?? '').toUpperCase();
  if (value === 'AGENT') return 'AGENT';
  if (value === 'GM') return 'GM';
  return 'HUMAN';
}

export function normalizeNoteStyle(raw?: string | null): NoteStyle {
  const value = String(raw ?? '').toUpperCase();
  const allowed: NoteStyle[] = ['MESSAGE', 'CLUSTER', 'STICKY', 'PHOTO', 'AUDIO', 'VIDEO', 'TODO', 'IDEA', 'CALENDAR'];
  return (allowed as string[]).includes(value) ? (value as NoteStyle) : 'MESSAGE';
}

export function normalizeAccentColor(raw?: string | null): AccentColor {
  const value = String(raw ?? '').toLowerCase();
  const allowed: AccentColor[] = ['lavender', 'mint', 'peach', 'sky', 'lemon', 'rose'];
  return (allowed as string[]).includes(value) ? (value as AccentColor) : 'lavender';
}

export function normalizeTodoPriority(raw?: string | null): TodoPriority {
  const value = String(raw ?? '').toUpperCase();
  if (value === 'LOW' || value === 'HIGH') return value;
  return 'MEDIUM';
}

export function normalizeTowerElement(raw?: string | null): TowerElement | null {
  const value = String(raw ?? '').toUpperCase();
  if (value === 'GENESIS' || value === 'EARTH' || value === 'WATER' || value === 'FIRE' || value === 'AIR') {
    return value as TowerElement;
  }
  return null;
}

/** Validates and clamps geographic coordinates (`lat` in [-90, 90], `lon` in [-180, 180]). */
export function normalizeNoteGeo(raw: unknown): NoteGeoLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const lat = Number(obj['lat']);
  const lon = Number(obj['lon']);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const label = typeof obj['label'] === 'string' ? obj['label'].trim().slice(0, 120) || null : null;
  const country = typeof obj['country'] === 'string' ? obj['country'].trim().slice(0, 80) || null : null;
  return {
    lat: round(lat, 5),
    lon: round(lon, 5),
    ...(label ? { label } : { label: null }),
    ...(country ? { country } : { country: null }),
  };
}

const INLINE_GEO_RE = /@geo\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s*,\s*([^)]+))?\s*\)/i;
const RAW_COORDS_RE = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** Parses `@geo(lat, lon, label)` inline markers or a raw `lat, lon` pair. */
export function parseNoteGeoText(raw?: string | null): NoteGeoLocation | null {
  if (!raw) return null;
  const inline = INLINE_GEO_RE.exec(raw);
  if (inline) {
    return normalizeNoteGeo({
      lat: Number(inline[1]),
      lon: Number(inline[2]),
      label: inline[3]?.trim() || null,
    });
  }
  const pair = RAW_COORDS_RE.exec(raw);
  if (pair) {
    return normalizeNoteGeo({
      lat: Number(pair[1]),
      lon: Number(pair[2]),
    });
  }
  return null;
}

export function mediaKindFromMime(mime?: string | null): NoteMediaKind {
  const clean = String(mime ?? '').toLowerCase();
  if (clean.startsWith('video/')) return 'VIDEO';
  if (clean.startsWith('audio/')) return 'AUDIO';
  if (clean.startsWith('image/')) return 'IMAGE';
  return 'DOCUMENT';
}

/* ────────────────────────────── Todo ────────────────────────────── */

export function computeTodoProgress(items?: Array<Pick<BoardTodoItem, 'completed'>> | null): BoardTodoStats {
  const list = items ?? [];
  const total = list.length;
  const completed = list.filter((item) => Boolean(item.completed)).length;
  return {
    total,
    completed,
    pending: total - completed,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}

/* ─────────────────────────── Theme presets ─────────────────────────── */

export const BOARD_STYLE_PRESETS: Record<BoardThemePreset, BoardStyleConfig> = {
  'pastel-day': {
    preset: 'pastel-day',
    gradient: ['#FEFCE8', '#F0F9FF', '#EDE9FE'],
    pattern: 'grid',
    accent: '#630ED4',
    cardTint: '#FFFFFF',
    cardOpacity: 0.88,
    isDark: false,
    decorations: ['city'],
  },
  'mint-garden': {
    preset: 'mint-garden',
    gradient: ['#F0FDF4', '#ECFEFF', '#DCFCE7'],
    pattern: 'dots',
    accent: '#047857',
    cardTint: '#FFFFFF',
    cardOpacity: 0.9,
    isDark: false,
    decorations: ['leaves'],
  },
  'lavender-dusk': {
    preset: 'lavender-dusk',
    gradient: ['#EDE9FE', '#E0E7FF', '#FCE7F3'],
    pattern: 'waves',
    accent: '#6D28D9',
    cardTint: '#FFFFFF',
    cardOpacity: 0.9,
    isDark: false,
    decorations: ['clouds'],
  },
  'sunset-peach': {
    preset: 'sunset-peach',
    gradient: ['#FFF7ED', '#FFEDD5', '#FECDD3'],
    pattern: 'grid',
    accent: '#C2410C',
    cardTint: '#FFFBF5',
    cardOpacity: 0.92,
    isDark: false,
    decorations: ['sun'],
  },
  'midnight-ink': {
    preset: 'midnight-ink',
    gradient: ['#0B1120', '#1E1B4B', '#312E81'],
    pattern: 'stars',
    accent: '#A78BFA',
    cardTint: '#1E293B',
    cardOpacity: 0.76,
    isDark: true,
    decorations: ['stars'],
  },
  'cyberpunk-neon': {
    preset: 'cyberpunk-neon',
    gradient: ['#070414', '#160A30', '#240E4A'],
    pattern: 'grid',
    accent: '#22D3EE',
    cardTint: '#141029',
    cardOpacity: 0.8,
    isDark: true,
    decorations: ['city'],
  },
  'deep-cosmos': {
    preset: 'deep-cosmos',
    gradient: ['#040714', '#0B1433', '#1B1145'],
    pattern: 'stars',
    accent: '#38BDF8',
    cardTint: '#0E172E',
    cardOpacity: 0.78,
    isDark: true,
    decorations: ['stars'],
  },
};

export interface BoardStylePaletteVariant {
  gradient: [string, string, string];
  accent: string;
  cardTint: string;
  cardOpacity: number;
  isDark: boolean;
}

export const BOARD_STYLE_LIGHT_VARIANTS: Record<BoardThemePreset, BoardStylePaletteVariant> = {
  'pastel-day': {
    gradient: ['#FEFCE8', '#F0F9FF', '#EDE9FE'],
    accent: '#630ED4',
    cardTint: '#FFFFFF',
    cardOpacity: 0.88,
    isDark: false,
  },
  'mint-garden': {
    gradient: ['#F0FDF4', '#ECFEFF', '#DCFCE7'],
    accent: '#047857',
    cardTint: '#FFFFFF',
    cardOpacity: 0.9,
    isDark: false,
  },
  'lavender-dusk': {
    gradient: ['#EDE9FE', '#E0E7FF', '#FCE7F3'],
    accent: '#6D28D9',
    cardTint: '#FFFFFF',
    cardOpacity: 0.9,
    isDark: false,
  },
  'sunset-peach': {
    gradient: ['#FFF7ED', '#FFEDD5', '#FECDD3'],
    accent: '#C2410C',
    cardTint: '#FFFBF5',
    cardOpacity: 0.92,
    isDark: false,
  },
  'midnight-ink': {
    gradient: ['#E0E7FF', '#DBEAFE', '#EDE9FE'],
    accent: '#4338CA',
    cardTint: '#F8FAFF',
    cardOpacity: 0.9,
    isDark: false,
  },
  'cyberpunk-neon': {
    gradient: ['#FDF2F8', '#E0F2FE', '#EDE9FE'],
    accent: '#0284C7',
    cardTint: '#FFFFFF',
    cardOpacity: 0.88,
    isDark: false,
  },
  'deep-cosmos': {
    gradient: ['#E0F2FE', '#E0E7FF', '#F3E8FF'],
    accent: '#0369A1',
    cardTint: '#F8FAFC',
    cardOpacity: 0.88,
    isDark: false,
  },
};

export const BOARD_STYLE_DARK_VARIANTS: Record<BoardThemePreset, BoardStylePaletteVariant> = {
  'pastel-day': {
    gradient: ['#0B1120', '#1E1B4B', '#2E1065'],
    accent: '#A78BFA',
    cardTint: '#1E293B',
    cardOpacity: 0.8,
    isDark: true,
  },
  'mint-garden': {
    gradient: ['#041B15', '#06332A', '#0F2942'],
    accent: '#34D399',
    cardTint: '#0F2924',
    cardOpacity: 0.8,
    isDark: true,
  },
  'lavender-dusk': {
    gradient: ['#0D0B1F', '#1E1642', '#2E1065'],
    accent: '#C084FC',
    cardTint: '#1B1633',
    cardOpacity: 0.8,
    isDark: true,
  },
  'sunset-peach': {
    gradient: ['#181026', '#2B1836', '#3A1C33'],
    accent: '#FB923C',
    cardTint: '#21182C',
    cardOpacity: 0.8,
    isDark: true,
  },
  'midnight-ink': {
    gradient: ['#0B1120', '#1E1B4B', '#312E81'],
    accent: '#A78BFA',
    cardTint: '#1E293B',
    cardOpacity: 0.76,
    isDark: true,
  },
  'cyberpunk-neon': {
    gradient: ['#070414', '#160A30', '#240E4A'],
    accent: '#22D3EE',
    cardTint: '#141029',
    cardOpacity: 0.8,
    isDark: true,
  },
  'deep-cosmos': {
    gradient: ['#040714', '#0B1433', '#1B1145'],
    accent: '#38BDF8',
    cardTint: '#0E172E',
    cardOpacity: 0.78,
    isDark: true,
  },
};

/**
 * Resolves a board style for the requested Light or Dark mode while preserving
 * the board's selected theme preset, scenery, pattern, poster, and icon.
 */
export function resolveThemeVariant(
  style: BoardStyleConfig | null | undefined,
  isDark: boolean,
): BoardStyleConfig {
  const base = style ?? DEFAULT_BOARD_STYLE;
  if (base.isDark === isDark) {
    return {
      ...base,
      gradient: [...base.gradient] as [string, string, string],
    };
  }
  const palette = isDark
    ? BOARD_STYLE_DARK_VARIANTS[base.preset] ?? BOARD_STYLE_DARK_VARIANTS['pastel-day']
    : BOARD_STYLE_LIGHT_VARIANTS[base.preset] ?? BOARD_STYLE_LIGHT_VARIANTS['pastel-day'];
  return {
    ...base,
    gradient: [...palette.gradient] as [string, string, string],
    accent: palette.accent,
    cardTint: palette.cardTint,
    cardOpacity: palette.cardOpacity,
    isDark: palette.isDark,
  };
}

export const BOARD_THEME_PRESETS: readonly BoardThemePreset[] = Object.keys(
  BOARD_STYLE_PRESETS,
) as BoardThemePreset[];

export const DEFAULT_BOARD_STYLE: BoardStyleConfig = { ...BOARD_STYLE_PRESETS['pastel-day'] };

const HEX_COLOR_RE = /^#[0-9a-f]{3,8}$/i;
const PATTERNS = ['grid', 'dots', 'waves', 'stars', 'none'] as const;
const DECORATIONS = ['city', 'clouds', 'leaves', 'sun', 'stars', 'none'] as const;
const SAFE_POSTER_URL_RE = /^(?:\/(?!\/)|https?:\/\/)/i;

export const BOARD_LOGO_ICON_PRESETS: readonly string[] = [
  '🍋', '🚀', '💡', '🎨', '📓', '⚙️', '🌍', '💨', '🧬', '🔥',
  '🛡️', '📦', '🧠', '💬', '🎬', '🎵', '📌', '🖥️', '🏠', '⭐',
];

export function sanitizePosterUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return null;
  return SAFE_POSTER_URL_RE.test(trimmed) ? trimmed : null;
}

export function sanitizeBoardIcon(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 16);
}

/** Coerces any partial/legacy board style into a complete, safe config. */
export function normalizeBoardStyle(input?: Partial<BoardStyleConfig> | null): BoardStyleConfig {
  const presetKey = (input?.preset ?? 'pastel-day') as BoardThemePreset;
  const base = BOARD_STYLE_PRESETS[presetKey] ?? DEFAULT_BOARD_STYLE;
  const gradient = Array.isArray(input?.gradient) && input.gradient.length === 3
    ? input.gradient.filter((color) => typeof color === 'string' && HEX_COLOR_RE.test(color))
    : [];
  const pattern = PATTERNS.includes((input?.pattern ?? base.pattern) as (typeof PATTERNS)[number])
    ? (input?.pattern as BoardStyleConfig['pattern'])
    : base.pattern;
  const decorations = Array.isArray(input?.decorations)
    ? input.decorations.filter((item): item is BoardStyleConfig['decorations'][number] =>
        DECORATIONS.includes(item as (typeof DECORATIONS)[number]),
      )
    : base.decorations;

  return {
    preset: base.preset,
    gradient: gradient.length === 3 ? (gradient as [string, string, string]) : [...base.gradient],
    pattern,
    accent: HEX_COLOR_RE.test(input?.accent ?? '') ? input!.accent! : base.accent,
    cardTint: HEX_COLOR_RE.test(input?.cardTint ?? '') ? input!.cardTint! : base.cardTint,
    cardOpacity: clamp(input?.cardOpacity ?? base.cardOpacity, 0.55, 0.98),
    isDark: input?.isDark ?? base.isDark,
    decorations: decorations.length > 0 ? decorations : base.decorations,
    posterUrl: sanitizePosterUrl(input?.posterUrl),
    icon: sanitizeBoardIcon(input?.icon),
    logoUrl: sanitizePosterUrl(input?.logoUrl),
  };
}

/* ───────────────────────────── Accents ───────────────────────────── */

export interface NoteAccentTokens {
  bg: string;
  ink: string;
  border: string;
  dot: string;
}

export const ACCENT_COLORS: readonly AccentColor[] = ['lavender', 'mint', 'peach', 'sky', 'lemon', 'rose'];

export const NOTE_ACCENT_TOKENS: Record<AccentColor, NoteAccentTokens> = {
  lavender: { bg: '#EDE9FE', ink: '#4C1D95', border: 'rgba(124, 58, 237, 0.28)', dot: '#8B5CF6' },
  mint: { bg: '#DCFCE7', ink: '#14532D', border: 'rgba(16, 185, 129, 0.28)', dot: '#10B981' },
  peach: { bg: '#FFEDD5', ink: '#7C2D12', border: 'rgba(249, 115, 22, 0.28)', dot: '#F97316' },
  sky: { bg: '#E0F2FE', ink: '#0C4A6E', border: 'rgba(14, 165, 233, 0.28)', dot: '#0EA5E9' },
  lemon: { bg: '#FEF9C3', ink: '#713F12', border: 'rgba(234, 179, 8, 0.32)', dot: '#EAB308' },
  rose: { bg: '#FCE7F3', ink: '#831843', border: 'rgba(236, 72, 153, 0.28)', dot: '#EC4899' },
};

export const NOTE_STYLES: readonly NoteStyle[] = [
  'MESSAGE',
  'CLUSTER',
  'STICKY',
  'PHOTO',
  'AUDIO',
  'VIDEO',
  'TODO',
  'IDEA',
  'CALENDAR',
];

/* ───────────────────────── Board privacy ───────────────────────── */

function normalizeAccessContext(ctxOrAdmin: boolean | BoardAccessContext = false): BoardAccessContext {
  return typeof ctxOrAdmin === 'boolean' ? { isAdmin: ctxOrAdmin } : ctxOrAdmin ?? {};
}

/**
 * The `allowAgents = false` invariant: the board is closed to MCP, agent profiles,
 * admin bypass and API tokens — exactly like the TimeLines private-diary guardrail.
 */
export function isAgentAccessBlocked(
  board: Pick<BoardPrivacySubject, 'allowAgents'>,
  ctxOrAdmin: boolean | BoardAccessContext = false,
): boolean {
  if (board.allowAgents !== false) return false;
  const ctx = normalizeAccessContext(ctxOrAdmin);
  return Boolean(ctx.isMcp || ctx.isAgent || ctx.isAdmin || ctx.isTokenAuth);
}

export function canViewBoard(
  board: BoardPrivacySubject,
  profileId: string | null | undefined,
  members: BoardMemberPermission[],
  ctxOrAdmin: boolean | BoardAccessContext = false,
): boolean {
  const ctx = normalizeAccessContext(ctxOrAdmin);
  if (isAgentAccessBlocked(board, ctx)) return false;
  if (board.privacy === 'PUBLIC') return true;
  if (!profileId) return false;
  if (board.ownerProfileId === profileId) return true;
  return members.some(
    (member) =>
      member.boardId === board.id &&
      member.profileId === profileId &&
      !(board.allowAgents === false && member.role === 'AGENT'),
  );
}

export function canPostToBoard(
  board: BoardPrivacySubject,
  profileId: string | null | undefined,
  members: BoardMemberPermission[],
  ctxOrAdmin: boolean | BoardAccessContext = false,
): boolean {
  const ctx = normalizeAccessContext(ctxOrAdmin);
  if (isAgentAccessBlocked(board, ctx)) return false;
  if (!profileId) return false;
  if (board.ownerProfileId === profileId) return true;
  const member = members.find((m) => m.boardId === board.id && m.profileId === profileId);
  if (member) {
    if (board.allowAgents === false && member.role === 'AGENT') return false;
    return member.role !== 'VIEWER' && member.canPost;
  }
  return board.privacy === 'PUBLIC';
}

export function canPinNotes(
  board: BoardPrivacySubject,
  profileId: string | null | undefined,
  members: BoardMemberPermission[],
  ctxOrAdmin: boolean | BoardAccessContext = false,
): boolean {
  const ctx = normalizeAccessContext(ctxOrAdmin);
  if (isAgentAccessBlocked(board, ctx)) return false;
  if (!profileId) return false;
  if (board.ownerProfileId === profileId) return true;
  const member = members.find((m) => m.boardId === board.id && m.profileId === profileId);
  if (member) {
    if (board.allowAgents === false && member.role === 'AGENT') return false;
    return member.role !== 'VIEWER' && member.canPin !== false;
  }
  return board.privacy === 'PUBLIC';
}

export function canManageBoardMembers(
  board: BoardPrivacySubject,
  profileId: string | null | undefined,
  members: BoardMemberPermission[],
  ctxOrAdmin: boolean | BoardAccessContext = false,
): boolean {
  const ctx = normalizeAccessContext(ctxOrAdmin);
  if (isAgentAccessBlocked(board, ctx)) return false;
  if (ctx.isAdmin && board.privacy === 'PUBLIC') return true;
  if (!profileId) return false;
  if (board.ownerProfileId === profileId) return true;
  const member = members.find((m) => m.boardId === board.id && m.profileId === profileId);
  return Boolean(member && (member.role === 'OWNER' || member.role === 'EDITOR'));
}

/** Author may always mutate own note; otherwise board edit rights are required. */
export function canMutateNote(
  board: BoardPrivacySubject,
  note: { authorProfileId: string | null },
  profileId: string | null | undefined,
  members: BoardMemberPermission[],
  ctxOrAdmin: boolean | BoardAccessContext = false,
): boolean {
  if (note.authorProfileId && note.authorProfileId === profileId) return true;
  return canPostToBoard(board, profileId, members, ctxOrAdmin);
}

export function isBoardManagerRole(role: BoardMemberRole): boolean {
  return role === 'OWNER' || role === 'EDITOR';
}

/* ─────────────────────────── Seasons ─────────────────────────── */

export const BOARDS_SEASONS_STREAM_SLUG = 'lemon-boards';

export function seasonsFeedSlugForBoard(slug: string): string {
  return `boards-${slug}`.slice(0, 64);
}

export function buildNoteExternalId(boardId: string, noteId: string): string {
  return `lemon-boards:${boardId}:note:${noteId}`;
}

/* ───────────────────── Board integrations (Seasons/TimeLines) ───────────────────── */

export interface BoardIntegrationFlags {
  seasonsEnabled?: boolean | null;
  timelinesEnabled?: boolean | null;
  /** A `TIMELINE` board always reads from the linked TimeLine, regardless of the flags. */
  boardKind?: BoardKind | null;
}

/** UI/API-facing mode: standalone, Seasons, TimeLines, or TimeLines → Seasons pass-through. */
export function boardIntegrationMode(board: BoardIntegrationFlags): BoardIntegrationMode {
  if (board.boardKind === 'TIMELINE') return 'TIMELINES';
  const timelines = Boolean(board.timelinesEnabled);
  const seasons = board.seasonsEnabled !== false;
  if (timelines) return seasons ? 'TIMELINES_SEASONS' : 'TIMELINES';
  return seasons ? 'SEASONS' : 'NONE';
}

export function isTimelinesPassThrough(board: BoardIntegrationFlags): boolean {
  return boardIntegrationMode(board) === 'TIMELINES_SEASONS';
}

/** Builds the public feed-app URL for a board's Lemon Seasons feed. */
export function buildSeasonsFeedUrl(baseUrl: string, feedSlug: string): string {
  const root = (baseUrl || '').replace(/\/+$/, '');
  const slug = (feedSlug || '').trim().replace(/^\/+/, '');
  return slug ? `${root}/all/${encodeURIComponent(slug)}` : root;
}

/** Builds the TimeLines board URL for the linked Lemon Universe board. */
export function buildTimelinesBoardUrl(baseUrl: string, boardSlugOrId: string | null | undefined): string | null {
  const slug = (boardSlugOrId || '').trim();
  if (!slug) return null;
  const root = (baseUrl || '').replace(/\/+$/, '');
  return `${root}/timelines/${encodeURIComponent(slug)}`;
}

/* ───────────────────── Timeline boards (read-only diary) ───────────────────── */

const TIMELINES_REF_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;

export function normalizeBoardKind(value: unknown): BoardKind {
  return value === 'TIMELINE' ? 'TIMELINE' : 'CANVAS';
}

export function normalizeBoardMode(value: unknown, fallbackKind?: BoardKind | string | null): BoardMode {
  const upper = String(value ?? '').toUpperCase();
  if (upper === 'SIMPLE' || upper === 'CANVAS') return 'SIMPLE';
  if (upper === 'DESKTOP' || upper === 'WORKSPACE') return 'DESKTOP';
  if (upper === 'QUESTS' || upper === 'QUEST') return 'QUESTS';
  if (upper === 'GLOBE' || upper === 'MAP' || upper === 'EARTH') return 'GLOBE';
  if (upper === 'DIARY') return 'DIARY';
  if (upper === 'VERTICAL_TIMELINE' || upper === 'VERTICAL' || upper === 'FEED') {
    return 'VERTICAL_TIMELINE';
  }
  if (upper === 'HORIZONTAL_TIMELINE' || upper === 'HORIZONTAL' || upper === 'CLOUD_TIMELINE' || upper === 'TIMELINE') {
    return 'HORIZONTAL_TIMELINE';
  }
  return fallbackKind === 'TIMELINE' ? 'DIARY' : 'SIMPLE';
}

export function normalizeBoardSemanticKind(value: unknown): BoardSemanticKind {
  const upper = String(value ?? '').toUpperCase();
  if (upper === 'GLOBAL_DAY' || upper === 'AGENT_SUMMARY' || upper === 'DIARY' || upper === 'TOWER') {
    return upper as BoardSemanticKind;
  }
  return 'BOARD';
}

export function normalizeNoteSemanticType(value: unknown, fallbackStyle?: NoteStyle): NoteSemanticType {
  const lower = String(value ?? '').toLowerCase();
  if (lower === 'proposal' || lower === 'action' || lower === 'thought') {
    return lower as NoteSemanticType;
  }
  if (fallbackStyle === 'IDEA' || fallbackStyle === 'CALENDAR') return 'proposal';
  if (fallbackStyle === 'TODO') return 'action';
  return 'thought';
}

export function normalizeTimelineAppearance(raw: unknown): TimelineAppearanceConfig {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const nowIndicatorMode = src.nowIndicatorMode === 'beam' ? 'beam' : 'orb';
  const cardDensity = src.cardDensity === 'compact' ? 'compact' : 'normal';
  const screenSize =
    src.screenSize === 'large' || src.screenSize === 'ultra' ? src.screenSize : 'standard';
  const dayTimeThemeEnabled = src.dayTimeThemeEnabled === false ? false : true;
  const dayTimeTransition = src.dayTimeTransition === 'instant' ? 'instant' : 'smooth';
  return {
    landscapeId: typeof src.landscapeId === 'string' && src.landscapeId.trim() ? src.landscapeId.trim() : 'dawn-horizon',
    nowIndicatorMode,
    cardDensity,
    screenSize,
    weatherLocation: typeof src.weatherLocation === 'string' && src.weatherLocation.trim() ? src.weatherLocation.trim() : null,
    dayTimeThemeEnabled,
    dayTimeTransition,
  };
}

const VALID_WIDGET_KINDS = new Set<BoardDesktopWidgetKind>([
  'ALL_NOTES_STACK',
  'COLLECTION_STACK',
  'FILTER_STACK',
  'MANUAL_STACK',
  'MEDIA_GALLERY',
  'WEATHER_SATELLITE',
  'TOP_LIKED_STACK',
  'TRASH',
  'FILES_BOARD',
  'QUEST_ROUTINE',
  'QUEST_CHECKLIST',
  'QUEST_HABIT_TREND',
]);

const VALID_LIKE_CADENCES = new Set<NoteLikeCadence>([
  'none',
  'once',
  'daily',
  'weekly',
  'persistent',
  'recurring',
]);

const VALID_NOTE_SORTS = new Set<BoardNoteSort>([
  'canvas',
  'recent',
  'chronological',
  'likes',
  'likes_recent',
  'liked_days',
  'persistent',
]);

function normalizeFilterCriteria(raw: unknown): BoardFilterPresetCriteria {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const rawTag = typeof src.tag === 'string' ? src.tag.trim().replace(/^#+/, '') : '';
  const rawTags = Array.isArray(src.tags) ? normalizeTags(src.tags as string[]) : [];
  const rawExcludeTags = Array.isArray(src.excludeTags) ? normalizeTags(src.excludeTags as string[]) : [];
  const rawActor = typeof src.actorId === 'string' ? src.actorId.trim() : '';
  const rawStyle = typeof src.style === 'string' && NOTE_STYLES.includes(src.style as NoteStyle) ? (src.style as NoteStyle) : null;
  const rawSearch = typeof src.search === 'string' ? src.search.trim().slice(0, 80) : '';
  const rawMinLikes = Number(src.minLikes);
  const minLikes = Number.isFinite(rawMinLikes) && rawMinLikes > 0 ? Math.floor(rawMinLikes) : null;
  const likeCadence =
    typeof src.likeCadence === 'string' && VALID_LIKE_CADENCES.has(src.likeCadence as NoteLikeCadence)
      ? (src.likeCadence as NoteLikeCadence)
      : null;
  const likedByActorId = typeof src.likedByActorId === 'string' && src.likedByActorId.trim() ? src.likedByActorId.trim() : null;
  const reactionEmoji = typeof src.reactionEmoji === 'string' && src.reactionEmoji.trim() ? normalizeReactionEmoji(src.reactionEmoji) : null;
  const sort =
    typeof src.sort === 'string' && VALID_NOTE_SORTS.has(src.sort as BoardNoteSort)
      ? (src.sort as BoardNoteSort)
      : null;
  return {
    tag: rawTag || null,
    ...(rawTags.length ? { tags: rawTags } : {}),
    ...(rawExcludeTags.length ? { excludeTags: rawExcludeTags } : {}),
    actorId: rawActor || null,
    style: rawStyle,
    pinnedOnly: Boolean(src.pinnedOnly),
    favoriteOnly: Boolean(src.favoriteOnly),
    search: rawSearch || null,
    ...(minLikes !== null ? { minLikes } : {}),
    ...(likeCadence ? { likeCadence } : {}),
    ...(likedByActorId ? { likedByActorId } : {}),
    ...(reactionEmoji ? { reactionEmoji } : {}),
    ...(sort ? { sort } : {}),
  };
}

export function normalizeFilterPresets(raw: unknown): BoardFilterPreset[] {
  const items = parseJsonArray<Record<string, unknown>>(raw, []);
  const out: BoardFilterPreset[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 48) : '';
    if (!name) continue;
    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `preset-${out.length + 1}`;
    if (seen.has(rawId)) continue;
    seen.add(rawId);
    const icon = typeof item.icon === 'string' && item.icon.trim() ? item.icon.trim().slice(0, 8) : '📁';
    out.push({
      id: rawId,
      name,
      icon,
      criteria: normalizeFilterCriteria(item.criteria),
    });
    if (out.length >= 24) break;
  }
  return out;
}

const VALID_MEDIA_KINDS = new Set<NoteMediaKind>(['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT']);

export function normalizeBoardAttachments(raw: unknown): BoardAttachmentItem[] {
  const items = parseJsonArray<Record<string, unknown>>(raw, []);
  const out: BoardAttachmentItem[] = [];
  const seen = new Set<string>();
  for (const entry of items) {
    if (!entry || typeof entry !== 'object') continue;
    const url = typeof entry.url === 'string' ? entry.url.trim().slice(0, 1024) : '';
    if (!url) continue;
    const rawId = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 80) : `att-${out.length + 1}`;
    if (seen.has(rawId)) continue;
    seen.add(rawId);
    const mimeType = typeof entry.mimeType === 'string' && entry.mimeType.trim() ? entry.mimeType.trim().slice(0, 140) : null;
    const rawKind = typeof entry.kind === 'string' ? entry.kind.toUpperCase() : '';
    const kind: NoteMediaKind = VALID_MEDIA_KINDS.has(rawKind as NoteMediaKind)
      ? (rawKind as NoteMediaKind)
      : mediaKindFromMime(mimeType);
    const filename =
      typeof entry.filename === 'string' && entry.filename.trim()
        ? entry.filename.trim().slice(0, 240)
        : 'attachment';
    const rawSize = Number(entry.sizeBytes);
    out.push({
      id: rawId,
      mediaAssetId:
        typeof entry.mediaAssetId === 'string' && entry.mediaAssetId.trim()
          ? entry.mediaAssetId.trim().slice(0, 120)
          : null,
      url,
      thumbnailUrl:
        typeof entry.thumbnailUrl === 'string' && entry.thumbnailUrl.trim()
          ? entry.thumbnailUrl.trim().slice(0, 1024)
          : null,
      filename,
      mimeType,
      sizeBytes: Number.isFinite(rawSize) && rawSize >= 0 ? Math.round(rawSize) : null,
      kind,
      title: typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim().slice(0, 160) : null,
      description:
        typeof entry.description === 'string' && entry.description.trim()
          ? entry.description.trim().slice(0, 400)
          : null,
      category:
        typeof entry.category === 'string' && entry.category.trim()
          ? entry.category.trim().slice(0, 48)
          : null,
      pinned: Boolean(entry.pinned),
      addedByProfileId:
        typeof entry.addedByProfileId === 'string' && entry.addedByProfileId.trim()
          ? entry.addedByProfileId.trim().slice(0, 120)
          : null,
      addedByProfileName:
        typeof entry.addedByProfileName === 'string' && entry.addedByProfileName.trim()
          ? entry.addedByProfileName.trim().slice(0, 120)
          : null,
      createdAt:
        typeof entry.createdAt === 'string' && entry.createdAt.trim()
          ? entry.createdAt.trim()
          : new Date().toISOString(),
    });
    if (out.length >= 100) break;
  }
  return out;
}

export function defaultDesktopWidgets(boardWidth: number = BOARD_LIMITS.defaultWidth, boardHeight: number = BOARD_LIMITS.defaultHeight): BoardDesktopWidget[] {
  const width = clamp(boardWidth, BOARD_LIMITS.minWidth, BOARD_LIMITS.maxWidth);
  const height = clamp(boardHeight, BOARD_LIMITS.minHeight, BOARD_LIMITS.maxHeight);
  const pos = clampNotePosition({
    x: Math.round(width / 2),
    y: Math.round(Math.min(height - 120, Math.max(460, height * 0.54))),
    boardWidth: width,
    boardHeight: height,
    noteWidth: 320,
  });
  return [
    {
      id: 'widget-all-notes-stack',
      kind: 'ALL_NOTES_STACK',
      title: 'Все Notes',
      x: pos.x,
      y: pos.y,
      width: 320,
      presetId: null,
      criteria: null,
      location: null,
    },
  ];
}

function normalizeWidgetsList(
  rawWidgets: unknown[],
  boardWidth: number,
  boardHeight: number,
): BoardDesktopWidget[] {
  const widgets: BoardDesktopWidget[] = [];
  const seen = new Set<string>();
  for (const entry of rawWidgets) {
    if (!entry || typeof entry !== 'object') continue;
    const w = entry as Record<string, unknown>;
    const kind = VALID_WIDGET_KINDS.has(w.kind as BoardDesktopWidgetKind)
      ? (w.kind as BoardDesktopWidgetKind)
      : null;
    if (!kind) continue;
    const id = typeof w.id === 'string' && w.id.trim() ? w.id.trim().slice(0, 64) : `widget-${widgets.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const widgetWidth = clamp(Number(w.width) || 320, 240, 640);
    const rawHeight = Number(w.height);
    const widgetHeight = Number.isFinite(rawHeight) && rawHeight > 0 ? clamp(Math.round(rawHeight), 180, 680) : null;
    const pos = clampNotePosition({
      x: Number(w.x ?? boardWidth / 2),
      y: Number(w.y ?? boardHeight / 2),
      boardWidth,
      boardHeight,
      noteWidth: widgetWidth,
    });
    const defaultTitle =
      kind === 'ALL_NOTES_STACK'
        ? 'Общая стопка'
        : kind === 'COLLECTION_STACK'
          ? 'Стопка коллекции'
          : kind === 'FILTER_STACK'
            ? 'Стек по фильтру'
            : kind === 'MANUAL_STACK'
              ? 'Простая стопка'
              : kind === 'TOP_LIKED_STACK'
                ? 'Топ по лайкам'
                : kind === 'MEDIA_GALLERY'
                  ? 'Галерея медиа'
                  : kind === 'TRASH'
                    ? 'Корзина'
                    : kind === 'FILES_BOARD'
                      ? 'Файлы доски'
                      : kind === 'QUEST_ROUTINE'
                        ? 'Рутинные задачи'
                        : kind === 'QUEST_CHECKLIST'
                          ? 'Живой чеклист'
                          : kind === 'QUEST_HABIT_TREND'
                            ? 'Трекер привычек'
                            : 'Спутник погоды';
    const noteIds = Array.isArray(w.noteIds)
      ? Array.from(
          new Set(
            w.noteIds
              .filter((nid): nid is string => typeof nid === 'string' && nid.trim().length > 0)
              .map((nid) => nid.trim()),
          ),
        ).slice(0, 300)
      : undefined;
    const questTemplateIds = Array.isArray(w.questTemplateIds)
      ? Array.from(
          new Set(
            w.questTemplateIds
              .filter((qid): qid is string => typeof qid === 'string' && qid.trim().length > 0)
              .map((qid) => qid.trim()),
          ),
        ).slice(0, 50)
      : undefined;
    widgets.push({
      id,
      kind,
      title: typeof w.title === 'string' && w.title.trim() ? w.title.trim().slice(0, 64) : defaultTitle,
      x: pos.x,
      y: pos.y,
      width: widgetWidth,
      height: widgetHeight,
      presetId: typeof w.presetId === 'string' && w.presetId.trim() ? w.presetId.trim().slice(0, 64) : null,
      collectionId:
        typeof w.collectionId === 'string' && w.collectionId.trim() ? w.collectionId.trim().slice(0, 64) : null,
      criteria: w.criteria ? normalizeFilterCriteria(w.criteria) : null,
      ...(noteIds !== undefined ? { noteIds } : {}),
      ...(questTemplateIds !== undefined ? { questTemplateIds } : {}),
      ...(w.hideStacked ? { hideStacked: true } : {}),
      location: typeof w.location === 'string' && w.location.trim() ? w.location.trim().slice(0, 80) : null,
    });
    if (widgets.length >= 24) break;
  }
  return widgets;
}

export function normalizeDesktopConfig(
  raw: unknown,
  boardWidth: number = BOARD_LIMITS.defaultWidth,
  boardHeight: number = BOARD_LIMITS.defaultHeight,
): BoardDesktopConfig {
  const src = (
    typeof raw === 'string'
      ? (() => {
          try {
            return JSON.parse(raw);
          } catch {
            return {};
          }
        })()
      : raw && typeof raw === 'object' && !Array.isArray(raw)
        ? raw
        : {}
  ) as Record<string, unknown>;

  const hideNotes = typeof src.hideNotes === 'boolean' ? src.hideNotes : true;
  const pinnedNoteIds = Array.isArray(src.pinnedNoteIds)
    ? Array.from(new Set(src.pinnedNoteIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim()))).slice(0, 200)
    : [];

  const rawWidgets = Array.isArray(src.widgets) ? src.widgets : null;
  const widgets = rawWidgets
    ? normalizeWidgetsList(rawWidgets, boardWidth, boardHeight)
    : defaultDesktopWidgets(boardWidth, boardHeight);

  return { hideNotes, pinnedNoteIds, widgets };
}

export function defaultSimpleBoardTab(
  boardWidth: number = BOARD_LIMITS.defaultWidth,
  boardHeight: number = BOARD_LIMITS.defaultHeight,
): SimpleBoardTab {
  return {
    id: 'simple-main',
    title: 'Основная',
    icon: '📌',
    pinnedNoteIds: [],
    placements: {},
    widgets: defaultDesktopWidgets(boardWidth, boardHeight),
  };
}

export function normalizeSimpleBoards(
  raw: unknown,
  boardWidth: number = BOARD_LIMITS.defaultWidth,
  boardHeight: number = BOARD_LIMITS.defaultHeight,
): SimpleBoardTab[] {
  const parsed =
    typeof raw === 'string'
      ? (() => {
          try {
            return JSON.parse(raw);
          } catch {
            return [];
          }
        })()
      : raw;
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return [defaultSimpleBoardTab(boardWidth, boardHeight)];
  }
  const tabs: SimpleBoardTab[] = [];
  const seen = new Set<string>();
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const rawId = typeof item.id === 'string' ? item.id.trim().slice(0, 64) : '';
    const id = rawId || `simple-${tabs.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const title = typeof item.title === 'string' && item.title.trim()
      ? item.title.trim().slice(0, 48)
      : `Доска ${tabs.length + 1}`;
    const icon = typeof item.icon === 'string' && item.icon.trim() ? item.icon.trim().slice(0, 8) : '📌';
    const pinnedNoteIds = Array.isArray(item.pinnedNoteIds)
      ? Array.from(new Set(item.pinnedNoteIds.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).map((n) => n.trim()))).slice(0, 200)
      : [];
    const placements: Record<string, SimpleBoardPlacement> = {};
    if (item.placements && typeof item.placements === 'object' && !Array.isArray(item.placements)) {
      for (const [noteId, pos] of Object.entries(item.placements as Record<string, unknown>)) {
        if (!noteId || !pos || typeof pos !== 'object') continue;
        const p = pos as Record<string, unknown>;
        if (!Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) continue;
        placements[noteId] = clampNotePosition({
          x: Number(p.x),
          y: Number(p.y),
          boardWidth,
          boardHeight,
          noteWidth: 260,
        });
      }
    }
    const widgets = Array.isArray(item.widgets)
      ? normalizeWidgetsList(item.widgets, boardWidth, boardHeight)
      : defaultDesktopWidgets(boardWidth, boardHeight);
    tabs.push({ id, title, icon, pinnedNoteIds, placements, widgets });
    if (tabs.length >= 16) break;
  }
  return tabs.length ? tabs : [defaultSimpleBoardTab(boardWidth, boardHeight)];
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HM_RE = /^\d{2}:\d{2}$/;

/** Returns dateKey (YYYY-MM-DD) and time (HH:mm) in Europe/Moscow (+03:00). */
export function getMoscowDateAndTime(now: Date = new Date()): { dateKey: string; time: string; timeMinutes: number } {
  const shifted = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const iso = shifted.toISOString();
  const dateKey = iso.slice(0, 10);
  const time = iso.slice(11, 16);
  return { dateKey, time, timeMinutes: parseTimeToMinutes(time) };
}

export function parseTimeToMinutes(time?: string | null): number {
  if (!time || !TIME_HM_RE.test(time.trim())) return 720;
  const [hh, mm] = time.trim().split(':').map(Number);
  return clamp(hh * 60 + mm, 0, 1439);
}

export function normalizeDateKey(raw?: string | null, fallback?: Date): string {
  const clean = (raw || '').trim();
  if (DATE_KEY_RE.test(clean)) return clean;
  return getMoscowDateAndTime(fallback).dateKey;
}

export function normalizeTimeHm(raw?: string | null, fallback?: Date): string {
  const clean = (raw || '').trim();
  if (TIME_HM_RE.test(clean)) {
    const [hh, mm] = clean.split(':').map(Number);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
  }
  return getMoscowDateAndTime(fallback).time;
}

export function buildOccurredAtIso(dateKey: string, time: string): string {
  const safeDate = DATE_KEY_RE.test(dateKey) ? dateKey : getMoscowDateAndTime().dateKey;
  const safeTime = TIME_HM_RE.test(time) ? time : '12:00';
  const d = new Date(`${safeDate}T${safeTime}:00+03:00`);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export function isTimelineBoard(board: { boardKind?: BoardKind | null } | null | undefined): boolean {
  return board?.boardKind === 'TIMELINE';
}

/**
 * Extracts the TimeLine board ref from whatever the user pasted:
 * `http://127.0.0.1:4210/timelines/coding-sessions`,
 * `http://127.0.0.1:3010/api/timelines/boards/coding-sessions`,
 * `timelines/coding-sessions`, `coding-sessions`, `board-coding-sessions`.
 * Returns `null` for anything that cannot be a board ref.
 */
export function parseTimelinesBoardRef(input: string | null | undefined): string | null {
  const raw = (input || '').trim();
  if (!raw) return null;

  const clean = (candidate: string): string | null => {
    let value = candidate.trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      return null;
    }
    return TIMELINES_REF_RE.test(value) ? value : null;
  };

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    try {
      const path = new URL(raw).pathname;
      const parts = path.split('/').filter(Boolean);
      const at = parts.lastIndexOf('timelines');
      if (at < 0) return null;
      const tail = parts.slice(at + 1).filter((part) => part !== 'boards');
      return tail.length === 1 ? clean(tail[0]) : null;
    } catch {
      return null;
    }
  }

  const withoutQuery = raw.split(/[?#]/)[0].replace(/^\/+/, '');
  const segments = withoutQuery.split('/').filter(Boolean);
  const last = segments[segments.length - 1];
  return last ? clean(last) : null;
}

/* ─────────────────────────── Misc helpers ─────────────────────────── */

export function isSameTag(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function needsSeasonsSync(note: { seasonsNoteId: string | null }): boolean {
  return !note.seasonsNoteId;
}

export function mediaTitle(media: Pick<BoardNoteMedia, 'filename' | 'caption' | 'kind'>, index = 0): string {
  return media.caption?.trim() || media.filename?.trim() || `Медиа ${index + 1}`;
}

export function parseJsonArray<T>(raw: unknown, fallback: T[] = []): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

/* ─────────────────────────── Likes & reactions ─────────────────────────── */

export const DEFAULT_REACTION_EMOJI = '❤️';

export const BOARD_REACTION_PRESETS: readonly string[] = [
  '❤️', '👍', '👎', '🔥', '🎉', '💡', '🤩', '😂', '🙏', '💎', '🤯', '😢',
];

/** Normalizes any user-supplied reaction emoji, defaulting to ❤️ when empty. */
export function normalizeReactionEmoji(raw?: string | null): string {
  if (typeof raw !== 'string') return DEFAULT_REACTION_EMOJI;
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return DEFAULT_REACTION_EMOJI;
  return Array.from(cleaned).slice(0, 8).join('');
}

function parseDateKeyUtcMs(dateKey: string): number {
  const clean = dateKey.trim();
  if (!DATE_KEY_RE.test(clean)) return Number.NaN;
  return Date.parse(`${clean}T00:00:00Z`);
}

/**
 * Classifies how a note has been liked over time (`daily`, `weekly`, `persistent`,
 * `recurring`, `once`, `none`) based on unique `YYYY-MM-DD` date keys.
 */
export function classifyLikeCadence(
  dateKeys: readonly string[],
  totalLikes: number = dateKeys.length,
): { cadence: NoteLikeCadence; likedDaysCount: number; spanDays: number; maxStreakDays: number } {
  if (totalLikes <= 0 || dateKeys.length === 0) {
    return { cadence: 'none', likedDaysCount: 0, spanDays: 0, maxStreakDays: 0 };
  }
  const uniqueMs = Array.from(
    new Set(dateKeys.map(parseDateKeyUtcMs).filter((ms) => Number.isFinite(ms))),
  ).sort((a, b) => a - b);

  if (uniqueMs.length === 0) {
    return { cadence: 'once', likedDaysCount: 1, spanDays: 1, maxStreakDays: 1 };
  }

  const likedDaysCount = uniqueMs.length;
  const DAY_MS = 86_400_000;
  const spanDays = Math.max(1, Math.round((uniqueMs[uniqueMs.length - 1] - uniqueMs[0]) / DAY_MS) + 1);

  if (likedDaysCount === 1) {
    return { cadence: 'once', likedDaysCount: 1, spanDays: 1, maxStreakDays: 1 };
  }

  const gaps: number[] = [];
  let maxStreakDays = 1;
  let currentStreak = 1;
  for (let i = 1; i < uniqueMs.length; i += 1) {
    const gap = Math.max(1, Math.round((uniqueMs[i] - uniqueMs[i - 1]) / DAY_MS));
    gaps.push(gap);
    if (gap === 1) {
      currentStreak += 1;
      if (currentStreak > maxStreakDays) maxStreakDays = currentStreak;
    } else {
      currentStreak = 1;
    }
  }

  const avgGap = gaps.reduce((sum, g) => sum + g, 0) / gaps.length;

  if (maxStreakDays >= 3 || (likedDaysCount >= 3 && avgGap <= 1.5)) {
    return { cadence: 'daily', likedDaysCount, spanDays, maxStreakDays };
  }
  if (
    (likedDaysCount >= 2 && gaps.every((g) => g >= 4 && g <= 10)) ||
    (likedDaysCount >= 3 && avgGap >= 4.5 && avgGap <= 9.5)
  ) {
    return { cadence: 'weekly', likedDaysCount, spanDays, maxStreakDays };
  }
  if (spanDays >= 14) {
    return { cadence: 'persistent', likedDaysCount, spanDays, maxStreakDays };
  }
  return { cadence: 'recurring', likedDaysCount, spanDays, maxStreakDays };
}

/* ─────────────────────────── Comments & emotions ─────────────────────────── */

export const BOARD_COMMENT_EMOTION_PRESETS: readonly string[] = [
  '😊', '🔥', '💡', '❤️', '🤔', '🎉', '😮', '😢', '😤', '🙏', '👍', '👎',
];

/** Normalizes an optional comment emotion emoji, returning null when blank. */
export function normalizeEmotionEmoji(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  return Array.from(cleaned).slice(0, 8).join('');
}

/** Builds a compact single-line snippet for comment previews on note cards. */
export function buildCommentSnippet(content: string, maxLen = 110): string {
  const collapsed = String(content || '').replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}
