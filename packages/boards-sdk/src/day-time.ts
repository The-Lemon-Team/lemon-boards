import { BOARD_STYLE_PRESETS, clamp } from './helpers';
import { BoardStyleConfig, BoardThemePreset } from './types';

export type DayTimePhaseId =
  | 'midnight'
  | 'dawn'
  | 'morning'
  | 'noon'
  | 'golden'
  | 'sunset'
  | 'twilight'
  | 'night';

export type DayTimeTransitionSpeed = 'smooth' | 'instant';

export interface DayTimePhasePreset {
  id: DayTimePhaseId;
  minutes: number;
  label: string;
  emoji: string;
}

export const DAY_TIME_QUICK_PHASES: readonly DayTimePhasePreset[] = [
  { id: 'dawn', minutes: 6 * 60 + 15, label: 'Рассвет', emoji: '🌅' },
  { id: 'noon', minutes: 13 * 60, label: 'День', emoji: '☀️' },
  { id: 'sunset', minutes: 19 * 60 + 30, label: 'Закат', emoji: '🌆' },
  { id: 'night', minutes: 23 * 60, label: 'Ночь', emoji: '🌙' },
];

export interface DayTimeThemeResult {
  minutes: number;
  timeLabel: string;
  phaseId: DayTimePhaseId;
  phaseLabel: string;
  phaseEmoji: string;
  nightFactor: number;
  style: BoardStyleConfig;
}

export interface CelestialOrbState {
  minutes: number;
  leftPct: number;
  topPct: number;
  moonFactor: number;
  sunRaysOpacity: number;
  starsOpacity: number;
  maskCx: number;
  maskCy: number;
  coreColor: string;
  edgeColor: string;
  glowColor: string;
  phaseId: DayTimePhaseId;
  phaseLabel: string;
  phaseEmoji: string;
  isNight: boolean;
}

interface ThemeKeyframe {
  minute: number;
  gradient: [string, string, string];
  accent: string;
  cardTint: string;
  cardOpacity: number;
  nightFactor: number;
}

interface OrbColorKeyframe {
  minute: number;
  coreColor: string;
  edgeColor: string;
  glowColor: string;
}

const MINUTES_PER_DAY = 1440;

const PRESET_DAY_KEYFRAMES: Record<BoardThemePreset, readonly ThemeKeyframe[]> = {
  'pastel-day': [
    { minute: 0, gradient: ['#0B1120', '#1E1B4B', '#2E1065'], accent: '#A78BFA', cardTint: '#1E293B', cardOpacity: 0.8, nightFactor: 1 },
    { minute: 270, gradient: ['#161A38', '#2A2356', '#3B2869'], accent: '#A78BFA', cardTint: '#252B48', cardOpacity: 0.82, nightFactor: 0.85 },
    { minute: 375, gradient: ['#FFF1F2', '#FEF3C7', '#E0E7FF'], accent: '#7C3AED', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0.18 },
    { minute: 510, gradient: ['#FEF9C3', '#E0F2FE', '#EDE9FE'], accent: '#6D28D9', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0.04 },
    { minute: 780, gradient: ['#FEFCE8', '#F0F9FF', '#EDE9FE'], accent: '#630ED4', cardTint: '#FFFFFF', cardOpacity: 0.88, nightFactor: 0 },
    { minute: 1050, gradient: ['#FEF3C7', '#F0F9FF', '#F3E8FF'], accent: '#7C3AED', cardTint: '#FFFDF9', cardOpacity: 0.9, nightFactor: 0.1 },
    { minute: 1170, gradient: ['#FFEDD5', '#FCE7F3', '#DDD6FE'], accent: '#9333EA', cardTint: '#FFFBF7', cardOpacity: 0.91, nightFactor: 0.32 },
    { minute: 1275, gradient: ['#1E1B4B', '#312E81', '#4C1D95'], accent: '#C4B5FD', cardTint: '#1E243B', cardOpacity: 0.82, nightFactor: 0.82 },
    { minute: 1380, gradient: ['#0F172A', '#1E1B4B', '#2E1065'], accent: '#A78BFA', cardTint: '#1E293B', cardOpacity: 0.8, nightFactor: 0.98 },
    { minute: 1440, gradient: ['#0B1120', '#1E1B4B', '#2E1065'], accent: '#A78BFA', cardTint: '#1E293B', cardOpacity: 0.8, nightFactor: 1 },
  ],
  'mint-garden': [
    { minute: 0, gradient: ['#041B15', '#06332A', '#0F2942'], accent: '#34D399', cardTint: '#0F2924', cardOpacity: 0.8, nightFactor: 1 },
    { minute: 270, gradient: ['#092922', '#10443B', '#173A54'], accent: '#34D399', cardTint: '#15342F', cardOpacity: 0.82, nightFactor: 0.85 },
    { minute: 375, gradient: ['#ECFDF5', '#FEF9C3', '#E0F2FE'], accent: '#059669', cardTint: '#FFFFFF', cardOpacity: 0.91, nightFactor: 0.18 },
    { minute: 510, gradient: ['#ECFDF5', '#E0F2FE', '#DCFCE7'], accent: '#047857', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0.04 },
    { minute: 780, gradient: ['#F0FDF4', '#ECFEFF', '#DCFCE7'], accent: '#047857', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0 },
    { minute: 1050, gradient: ['#FEFCE8', '#ECFDF5', '#CCFBF1'], accent: '#0D9488', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0.1 },
    { minute: 1170, gradient: ['#FEF3C7', '#D1FAE5', '#CCFBF1'], accent: '#0F766E', cardTint: '#FFFDF7', cardOpacity: 0.91, nightFactor: 0.3 },
    { minute: 1275, gradient: ['#0A2E2B', '#113F47', '#1E293B'], accent: '#5EEAD4', cardTint: '#11282B', cardOpacity: 0.82, nightFactor: 0.82 },
    { minute: 1380, gradient: ['#052019', '#08362D', '#102C42'], accent: '#34D399', cardTint: '#0F2924', cardOpacity: 0.8, nightFactor: 0.98 },
    { minute: 1440, gradient: ['#041B15', '#06332A', '#0F2942'], accent: '#34D399', cardTint: '#0F2924', cardOpacity: 0.8, nightFactor: 1 },
  ],
  'lavender-dusk': [
    { minute: 0, gradient: ['#0D0B1F', '#1E1642', '#2E1065'], accent: '#C084FC', cardTint: '#1B1633', cardOpacity: 0.8, nightFactor: 1 },
    { minute: 270, gradient: ['#191436', '#2A1F59', '#3D1975'], accent: '#C084FC', cardTint: '#241D42', cardOpacity: 0.82, nightFactor: 0.85 },
    { minute: 375, gradient: ['#FDF2F8', '#F5F3FF', '#E0E7FF'], accent: '#7C3AED', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0.16 },
    { minute: 510, gradient: ['#F5F3FF', '#EEF2FF', '#F3E8FF'], accent: '#6D28D9', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0.04 },
    { minute: 780, gradient: ['#F5F3FF', '#EEF2FF', '#FAE8FF'], accent: '#6D28D9', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0 },
    { minute: 1050, gradient: ['#F3E8FF', '#E0E7FF', '#FCE7F3'], accent: '#6D28D9', cardTint: '#FDFBFF', cardOpacity: 0.9, nightFactor: 0.12 },
    { minute: 1170, gradient: ['#EDE9FE', '#E0E7FF', '#FCE7F3'], accent: '#6D28D9', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0.28 },
    { minute: 1275, gradient: ['#241645', '#3B1D6B', '#4A1D5E'], accent: '#D8B4FE', cardTint: '#22183A', cardOpacity: 0.82, nightFactor: 0.82 },
    { minute: 1380, gradient: ['#110E27', '#22194A', '#32126A'], accent: '#C084FC', cardTint: '#1B1633', cardOpacity: 0.8, nightFactor: 0.98 },
    { minute: 1440, gradient: ['#0D0B1F', '#1E1642', '#2E1065'], accent: '#C084FC', cardTint: '#1B1633', cardOpacity: 0.8, nightFactor: 1 },
  ],
  'sunset-peach': [
    { minute: 0, gradient: ['#0B132B', '#1C2541', '#2B193D'], accent: '#FB923C', cardTint: '#182036', cardOpacity: 0.8, nightFactor: 1 },
    { minute: 270, gradient: ['#161B38', '#29294B', '#3E2247'], accent: '#FB923C', cardTint: '#212740', cardOpacity: 0.82, nightFactor: 0.85 },
    { minute: 375, gradient: ['#FEF9C3', '#FFEDD5', '#FCE7F3'], accent: '#EA580C', cardTint: '#FFFDF9', cardOpacity: 0.92, nightFactor: 0.16 },
    { minute: 510, gradient: ['#FFFBEB', '#FEF3C7', '#FFEDD5'], accent: '#D97706', cardTint: '#FFFFFF', cardOpacity: 0.91, nightFactor: 0.04 },
    { minute: 780, gradient: ['#FFFBEB', '#E0F2FE', '#FFEDD5'], accent: '#D97706', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0 },
    { minute: 1050, gradient: ['#FFF7ED', '#FEF3C7', '#FED7AA'], accent: '#EA580C', cardTint: '#FFFDF8', cardOpacity: 0.91, nightFactor: 0.12 },
    { minute: 1170, gradient: ['#FFF7ED', '#FFEDD5', '#FECDD3'], accent: '#C2410C', cardTint: '#FFFBF5', cardOpacity: 0.92, nightFactor: 0.28 },
    { minute: 1275, gradient: ['#2A142D', '#431C3A', '#1E293B'], accent: '#FDBA74', cardTint: '#24182B', cardOpacity: 0.82, nightFactor: 0.82 },
    { minute: 1380, gradient: ['#101630', '#202444', '#311A3F'], accent: '#FB923C', cardTint: '#182036', cardOpacity: 0.8, nightFactor: 0.98 },
    { minute: 1440, gradient: ['#0B132B', '#1C2541', '#2B193D'], accent: '#FB923C', cardTint: '#182036', cardOpacity: 0.8, nightFactor: 1 },
  ],
  'midnight-ink': [
    { minute: 0, gradient: ['#0B1120', '#1E1B4B', '#312E81'], accent: '#A78BFA', cardTint: '#1E293B', cardOpacity: 0.74, nightFactor: 1 },
    { minute: 270, gradient: ['#0F172A', '#231F57', '#3B2C7A'], accent: '#A78BFA', cardTint: '#1E293B', cardOpacity: 0.76, nightFactor: 0.88 },
    { minute: 375, gradient: ['#172554', '#312E81', '#581C87'], accent: '#FBBF24', cardTint: '#1E293B', cardOpacity: 0.8, nightFactor: 0.45 },
    { minute: 510, gradient: ['#1E3A8A', '#1D4ED8', '#4338CA'], accent: '#93C5FD', cardTint: '#1E293B', cardOpacity: 0.82, nightFactor: 0.24 },
    { minute: 780, gradient: ['#172554', '#1E40AF', '#3730A3'], accent: '#60A5FA', cardTint: '#1E293B', cardOpacity: 0.82, nightFactor: 0.16 },
    { minute: 1050, gradient: ['#1E1B4B', '#312E81', '#4C1D95'], accent: '#C4B5FD', cardTint: '#1E293B', cardOpacity: 0.8, nightFactor: 0.35 },
    { minute: 1170, gradient: ['#2E1065', '#4C1D95', '#701A75'], accent: '#F472B6', cardTint: '#23193B', cardOpacity: 0.78, nightFactor: 0.58 },
    { minute: 1275, gradient: ['#131434', '#261D59', '#3B1D6B'], accent: '#A78BFA', cardTint: '#1E293B', cardOpacity: 0.76, nightFactor: 0.86 },
    { minute: 1380, gradient: ['#0B1120', '#1E1B4B', '#312E81'], accent: '#A78BFA', cardTint: '#1E293B', cardOpacity: 0.74, nightFactor: 0.98 },
    { minute: 1440, gradient: ['#0B1120', '#1E1B4B', '#312E81'], accent: '#A78BFA', cardTint: '#1E293B', cardOpacity: 0.74, nightFactor: 1 },
  ],
  'cyberpunk-neon': [
    { minute: 0, gradient: ['#070414', '#160A30', '#240E4A'], accent: '#22D3EE', cardTint: '#141029', cardOpacity: 0.8, nightFactor: 1 },
    { minute: 270, gradient: ['#0C0720', '#1E0E3D', '#321459'], accent: '#22D3EE', cardTint: '#181230', cardOpacity: 0.82, nightFactor: 0.86 },
    { minute: 375, gradient: ['#FCE7F3', '#E0F2FE', '#EDE9FE'], accent: '#0284C7', cardTint: '#FFFFFF', cardOpacity: 0.9, nightFactor: 0.22 },
    { minute: 510, gradient: ['#FDF2F8', '#E0F2FE', '#EDE9FE'], accent: '#0284C7', cardTint: '#FFFFFF', cardOpacity: 0.88, nightFactor: 0.06 },
    { minute: 780, gradient: ['#F0F9FF', '#E0E7FF', '#FCE7F3'], accent: '#0369A1', cardTint: '#FFFFFF', cardOpacity: 0.88, nightFactor: 0 },
    { minute: 1050, gradient: ['#FAE8FF', '#E0F2FE', '#DDD6FE'], accent: '#7C3AED', cardTint: '#FDFBFF', cardOpacity: 0.88, nightFactor: 0.14 },
    { minute: 1170, gradient: ['#2E1065', '#4C1D95', '#831843'], accent: '#F472B6', cardTint: '#211338', cardOpacity: 0.82, nightFactor: 0.58 },
    { minute: 1275, gradient: ['#12082B', '#240E4A', '#3B0F5C'], accent: '#22D3EE', cardTint: '#16102E', cardOpacity: 0.8, nightFactor: 0.88 },
    { minute: 1380, gradient: ['#070414', '#160A30', '#240E4A'], accent: '#22D3EE', cardTint: '#141029', cardOpacity: 0.8, nightFactor: 0.98 },
    { minute: 1440, gradient: ['#070414', '#160A30', '#240E4A'], accent: '#22D3EE', cardTint: '#141029', cardOpacity: 0.8, nightFactor: 1 },
  ],
  'deep-cosmos': [
    { minute: 0, gradient: ['#040714', '#0B1433', '#1B1145'], accent: '#38BDF8', cardTint: '#0E172E', cardOpacity: 0.78, nightFactor: 1 },
    { minute: 270, gradient: ['#080E24', '#121E48', '#261759'], accent: '#38BDF8', cardTint: '#121C38', cardOpacity: 0.8, nightFactor: 0.88 },
    { minute: 375, gradient: ['#E0F2FE', '#E0E7FF', '#F3E8FF'], accent: '#0369A1', cardTint: '#F8FAFC', cardOpacity: 0.9, nightFactor: 0.22 },
    { minute: 510, gradient: ['#E0F2FE', '#DBEAFE', '#EDE9FE'], accent: '#0369A1', cardTint: '#F8FAFC', cardOpacity: 0.88, nightFactor: 0.06 },
    { minute: 780, gradient: ['#F0F9FF', '#E0E7FF', '#F3E8FF'], accent: '#0284C7', cardTint: '#FFFFFF', cardOpacity: 0.88, nightFactor: 0 },
    { minute: 1050, gradient: ['#DBEAFE', '#E0E7FF', '#F5D0FE'], accent: '#4F46E5', cardTint: '#F8FAFC', cardOpacity: 0.88, nightFactor: 0.14 },
    { minute: 1170, gradient: ['#172554', '#312E81', '#4C1D95'], accent: '#7DD3FC', cardTint: '#162040', cardOpacity: 0.82, nightFactor: 0.56 },
    { minute: 1275, gradient: ['#0A102B', '#151E4A', '#29175E'], accent: '#38BDF8', cardTint: '#111A36', cardOpacity: 0.8, nightFactor: 0.86 },
    { minute: 1380, gradient: ['#040714', '#0B1433', '#1B1145'], accent: '#38BDF8', cardTint: '#0E172E', cardOpacity: 0.78, nightFactor: 0.98 },
    { minute: 1440, gradient: ['#040714', '#0B1433', '#1B1145'], accent: '#38BDF8', cardTint: '#0E172E', cardOpacity: 0.78, nightFactor: 1 },
  ],
};

const ORB_COLOR_KEYFRAMES: readonly OrbColorKeyframe[] = [
  { minute: 0, coreColor: '#F8FAFC', edgeColor: '#A5B4FC', glowColor: '#818CF8' },
  { minute: 270, coreColor: '#E0E7FF', edgeColor: '#818CF8', glowColor: '#6366F1' },
  { minute: 375, coreColor: '#FEF3C7', edgeColor: '#FB923C', glowColor: '#FDBA74' },
  { minute: 510, coreColor: '#FEF08A', edgeColor: '#F59E0B', glowColor: '#FBBF24' },
  { minute: 780, coreColor: '#FEF9C3', edgeColor: '#F59E0B', glowColor: '#FBBF24' },
  { minute: 1050, coreColor: '#FDE68A', edgeColor: '#F97316', glowColor: '#FB923C' },
  { minute: 1170, coreColor: '#FED7AA', edgeColor: '#F43F5E', glowColor: '#FB7185' },
  { minute: 1275, coreColor: '#E0E7FF', edgeColor: '#818CF8', glowColor: '#A78BFA' },
  { minute: 1380, coreColor: '#F8FAFC', edgeColor: '#A5B4FC', glowColor: '#818CF8' },
  { minute: 1440, coreColor: '#F8FAFC', edgeColor: '#A5B4FC', glowColor: '#818CF8' },
];

const SKY_ARC_NODES: ReadonlyArray<{ minute: number; topPct: number }> = [
  { minute: 0, topPct: 22 },
  { minute: 360, topPct: 56 },
  { minute: 795, topPct: 14 },
  { minute: 1185, topPct: 54 },
  { minute: 1440, topPct: 22 },
];

export function wrapDayMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 12 * 60;
  const mod = minutes % MINUTES_PER_DAY;
  return mod < 0 ? mod + MINUTES_PER_DAY : mod;
}

export function formatDayMinutes(minutes: number): string {
  const rounded = Math.round(wrapDayMinutes(minutes)) % MINUTES_PER_DAY;
  const hh = Math.floor(rounded / 60);
  const mm = rounded % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Smooth circular interpolation across the 24h clock along the shortest arc. */
export function interpolateDayMinutes(fromMinutes: number, toMinutes: number, progress: number): number {
  const start = wrapDayMinutes(fromMinutes);
  const end = wrapDayMinutes(toMinutes);
  const t = clamp(progress, 0, 1);
  let delta = end - start;
  if (delta > MINUTES_PER_DAY / 2) delta -= MINUTES_PER_DAY;
  if (delta < -MINUTES_PER_DAY / 2) delta += MINUTES_PER_DAY;
  return wrapDayMinutes(start + delta * t);
}

function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function cosineEase(t: number): number {
  const x = clamp(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [255, 255, 255];
}

export function interpolateHexColor(hexA: string, hexB: string, t: number): string {
  const factor = clamp(t, 0, 1);
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * factor);
  const g = Math.round(g1 + (g2 - g1) * factor);
  const b = Math.round(b1 + (b2 - b1) * factor);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
}

export function hexRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function findKeyframePair<T extends { minute: number }>(
  keyframes: readonly T[],
  minutes: number,
): { prev: T; next: T; ratio: number } {
  const m = wrapDayMinutes(minutes);
  for (let i = 0; i < keyframes.length - 1; i++) {
    const prev = keyframes[i];
    const next = keyframes[i + 1];
    if (m >= prev.minute && m <= next.minute) {
      const span = Math.max(1, next.minute - prev.minute);
      return { prev, next, ratio: clamp((m - prev.minute) / span, 0, 1) };
    }
  }
  const last = keyframes[keyframes.length - 1];
  return { prev: last, next: last, ratio: 0 };
}

export function describeDayTimePhase(minutes: number): {
  phaseId: DayTimePhaseId;
  phaseLabel: string;
  phaseEmoji: string;
} {
  const m = wrapDayMinutes(minutes);
  if (m < 285) return { phaseId: 'midnight', phaseLabel: 'Полночь', phaseEmoji: '🌙' };
  if (m < 435) return { phaseId: 'dawn', phaseLabel: 'Рассвет', phaseEmoji: '🌅' };
  if (m < 630) return { phaseId: 'morning', phaseLabel: 'Утро', phaseEmoji: '🌤️' };
  if (m < 990) return { phaseId: 'noon', phaseLabel: 'День', phaseEmoji: '☀️' };
  if (m < 1110) return { phaseId: 'golden', phaseLabel: 'Золотой час', phaseEmoji: '🌇' };
  if (m < 1230) return { phaseId: 'sunset', phaseLabel: 'Закат', phaseEmoji: '🌆' };
  if (m < 1320) return { phaseId: 'twilight', phaseLabel: 'Сумерки', phaseEmoji: '🌌' };
  return { phaseId: 'night', phaseLabel: 'Ночь', phaseEmoji: '🌙' };
}

/**
 * Resolves an intermediate BoardStyleConfig for any minute of the day (0..1439),
 * preserving the board's preset character while keeping frosted card contrast safe.
 */
export function resolveDayTimeStyle(baseStyle: BoardStyleConfig, minutes: number): DayTimeThemeResult {
  const m = wrapDayMinutes(minutes);
  const preset = BOARD_STYLE_PRESETS[baseStyle.preset] ? baseStyle.preset : 'pastel-day';
  const keyframes = PRESET_DAY_KEYFRAMES[preset];
  const { prev, next, ratio } = findKeyframePair(keyframes, m);
  const cardRatio = smoothstep(ratio);

  const gradient: [string, string, string] = [
    interpolateHexColor(prev.gradient[0], next.gradient[0], ratio),
    interpolateHexColor(prev.gradient[1], next.gradient[1], ratio),
    interpolateHexColor(prev.gradient[2], next.gradient[2], ratio),
  ];
  const accent = interpolateHexColor(prev.accent, next.accent, ratio);
  const cardTint = interpolateHexColor(prev.cardTint, next.cardTint, cardRatio);
  const cardOpacity = Math.round((prev.cardOpacity + (next.cardOpacity - prev.cardOpacity) * cardRatio) * 100) / 100;
  const nightFactor = Math.round((prev.nightFactor + (next.nightFactor - prev.nightFactor) * ratio) * 1000) / 1000;
  const isDark = hexRelativeLuminance(cardTint) < 0.36;
  const phase = describeDayTimePhase(m);

  return {
    minutes: m,
    timeLabel: formatDayMinutes(m),
    ...phase,
    nightFactor,
    style: {
      ...baseStyle,
      gradient,
      accent,
      cardTint,
      cardOpacity,
      isDark,
    },
  };
}

/**
 * Computes Moon <-> Sun morphing state and continuous sky arc position for the horizontal timeline.
 */
export function computeCelestialOrb(minutes: number, startHour = 8, endHour = 24): CelestialOrbState {
  const m = wrapDayMinutes(minutes);
  const startMins = clamp(startHour, 0, 23) * 60;
  const endMins = clamp(endHour, startHour + 1, 24) * 60;
  const span = Math.max(60, endMins - startMins);

  let leftPct: number;
  if (m >= startMins) {
    leftPct = clamp(((m - startMins) / span) * 100, 4, 96);
  } else {
    const preDawnProgress = startMins > 0 ? m / startMins : 0;
    leftPct = 10 - 6 * preDawnProgress;
  }

  const verticalPair = findKeyframePair(SKY_ARC_NODES, m);
  const topPct =
    Math.round(
      (verticalPair.prev.topPct +
        (verticalPair.next.topPct - verticalPair.prev.topPct) * cosineEase(verticalPair.ratio)) *
        10,
    ) / 10;

  let moonFactor = 0;
  if (m < 285) {
    moonFactor = 1;
  } else if (m < 435) {
    moonFactor = 1 - smoothstep((m - 285) / 150);
  } else if (m < 1095) {
    moonFactor = 0;
  } else if (m < 1245) {
    moonFactor = smoothstep((m - 1095) / 150);
  } else {
    moonFactor = 1;
  }
  moonFactor = Math.round(clamp(moonFactor, 0, 1) * 1000) / 1000;

  let sunRaysOpacity = 0;
  if (m >= 345 && m < 540) {
    sunRaysOpacity = smoothstep((m - 345) / 195);
  } else if (m >= 540 && m <= 1020) {
    sunRaysOpacity = 1;
  } else if (m > 1020 && m <= 1170) {
    sunRaysOpacity = 1 - smoothstep((m - 1020) / 150);
  }
  sunRaysOpacity = Math.round(clamp(sunRaysOpacity, 0, 1) * 1000) / 1000;

  let starsOpacity = 0;
  if (m <= 270 || m >= 1290) {
    starsOpacity = 1;
  } else if (m > 270 && m < 375) {
    starsOpacity = 1 - smoothstep((m - 270) / 105);
  } else if (m > 1185 && m < 1290) {
    starsOpacity = smoothstep((m - 1185) / 105);
  }
  starsOpacity = Math.round(clamp(starsOpacity, 0, 1) * 1000) / 1000;

  const shadowSign = m < 780 ? 1 : -1;
  const maskDist = 42 - moonFactor * 30;
  const maskCx = Math.round((32 + shadowSign * maskDist * 0.78) * 10) / 10;
  const maskCy = Math.round((32 - maskDist * 0.625) * 10) / 10;

  const colorPair = findKeyframePair(ORB_COLOR_KEYFRAMES, m);
  const coreColor = interpolateHexColor(colorPair.prev.coreColor, colorPair.next.coreColor, colorPair.ratio);
  const edgeColor = interpolateHexColor(colorPair.prev.edgeColor, colorPair.next.edgeColor, colorPair.ratio);
  const glowColor = interpolateHexColor(colorPair.prev.glowColor, colorPair.next.glowColor, colorPair.ratio);
  const phase = describeDayTimePhase(m);

  return {
    minutes: m,
    leftPct: Math.round(leftPct * 10) / 10,
    topPct,
    moonFactor,
    sunRaysOpacity,
    starsOpacity,
    maskCx,
    maskCy,
    coreColor,
    edgeColor,
    glowColor,
    ...phase,
    isNight: moonFactor >= 0.5,
  };
}
