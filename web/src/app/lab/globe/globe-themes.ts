export type GlobeThemeId = 'realistic' | 'cartoon' | 'pastel' | 'night';

export interface GlobeThemePalette {
  id: GlobeThemeId;
  label: string;
  icon: string;
  isDark: boolean;
  /** Switches between realistic atmospheric Earth shading vs cel-shaded cartoon style. */
  realisticShading: boolean;
  bgStops: readonly [string, string, string];
  starColor: string;
  haloInner: string;
  haloOuter: string;
  oceanStops: readonly [string, string, string];
  oceanSpecular: string;
  oceanShadow: string;
  oceanRimStroke: string;
  graticuleColor: string;
  waveColor: string;
  coastGlow: string;
  coastStroke: string;
  countryPalette: readonly string[];
  countryBorder: string;
  countryNoteFill: string;
  countryHoverFill: string;
  countryActiveFill: string;
  countryActiveBorder: string;
  countryLabelInk: string;
  countryLabelHalo: string;
  biomes: {
    meadow: string;
    tropical: string;
    ice: string;
    desert: string;
  };
  mountainRock: string;
  mountainSnow: string;
  treeCrown: string;
  treeTrunk: string;
  cloudFill: string;
  cloudShadow: string;
  moonFill: string;
  moonCrater: string;
  arcFallback: string;
  labelBg: string;
  labelInk: string;
  labelBorder: string;
}

export const GLOBE_THEMES: Record<GlobeThemeId, GlobeThemePalette> = {
  realistic: {
    id: 'realistic',
    label: 'Реалистичный',
    icon: '🌐',
    isDark: true,
    realisticShading: true,
    bgStops: ['#050915', '#081226', '#040711'],
    starColor: 'rgba(226, 238, 255, 0.85)',
    haloInner: 'rgba(84, 178, 255, 0.44)',
    haloOuter: 'rgba(37, 99, 235, 0)',
    oceanStops: ['#1c6396', '#0f3d6e', '#061a36'],
    oceanSpecular: 'rgba(186, 230, 253, 0.14)',
    oceanShadow: 'rgba(2, 6, 18, 0.62)',
    oceanRimStroke: 'rgba(125, 211, 252, 0.55)',
    graticuleColor: 'rgba(148, 197, 255, 0.09)',
    waveColor: 'rgba(186, 230, 253, 0.1)',
    coastGlow: 'rgba(56, 189, 248, 0.2)',
    coastStroke: 'rgba(148, 210, 235, 0.45)',
    countryPalette: ['#3d6b4c', '#4c7550', '#587849', '#8a7a56', '#3e665a', '#d4e4f0'],
    countryBorder: 'rgba(226, 242, 255, 0.34)',
    countryNoteFill: 'rgba(56, 189, 248, 0.24)',
    countryHoverFill: 'rgba(186, 230, 253, 0.28)',
    countryActiveFill: 'rgba(250, 204, 21, 0.38)',
    countryActiveBorder: '#fbbf24',
    countryLabelInk: '#f8fafc',
    countryLabelHalo: 'rgba(6, 14, 30, 0.88)',
    biomes: {
      meadow: '#426e4b',
      tropical: '#2f5c41',
      ice: '#dbeafe',
      desert: '#9c865b',
    },
    mountainRock: '#64748b',
    mountainSnow: '#e2e8f0',
    treeCrown: '#2f5e42',
    treeTrunk: '#5c4b3f',
    cloudFill: 'rgba(241, 247, 255, 0.24)',
    cloudShadow: 'rgba(2, 6, 23, 0.26)',
    moonFill: '#e2e8f0',
    moonCrater: '#cbd5e1',
    arcFallback: '#38bdf8',
    labelBg: 'rgba(8, 17, 36, 0.92)',
    labelInk: '#f8fafc',
    labelBorder: 'rgba(125, 211, 252, 0.42)',
  },
  cartoon: {
    id: 'cartoon',
    label: 'Мультяшная',
    icon: '🌍',
    isDark: false,
    realisticShading: false,
    bgStops: ['#dff4ff', '#eef8ff', '#fff7df'],
    starColor: 'rgba(245, 184, 46, 0.55)',
    haloInner: 'rgba(116, 215, 255, 0.42)',
    haloOuter: 'rgba(116, 215, 255, 0)',
    oceanStops: ['#6cd8ff', '#31a8e4', '#1d75bf'],
    oceanSpecular: 'rgba(255, 255, 255, 0.34)',
    oceanShadow: 'rgba(14, 52, 108, 0.28)',
    oceanRimStroke: '#1a5687',
    graticuleColor: 'rgba(255, 255, 255, 0.16)',
    waveColor: 'rgba(255, 255, 255, 0.36)',
    coastGlow: 'rgba(255, 245, 198, 0.55)',
    coastStroke: '#1e5b43',
    countryPalette: ['#80dc67', '#56c779', '#a5e16a', '#f6d67a', '#6dd3a8', '#f4fbff'],
    countryBorder: 'rgba(24, 83, 60, 0.48)',
    countryNoteFill: 'rgba(254, 240, 138, 0.42)',
    countryHoverFill: 'rgba(255, 255, 255, 0.34)',
    countryActiveFill: 'rgba(253, 224, 71, 0.55)',
    countryActiveBorder: '#f59e0b',
    countryLabelInk: '#12382b',
    countryLabelHalo: 'rgba(255, 255, 255, 0.88)',
    biomes: {
      meadow: '#7bd85e',
      tropical: '#54c468',
      ice: '#f4fbff',
      desert: '#f5d27b',
    },
    mountainRock: '#8d7b74',
    mountainSnow: '#ffffff',
    treeCrown: '#2f9e53',
    treeTrunk: '#7d5438',
    cloudFill: 'rgba(255, 255, 255, 0.88)',
    cloudShadow: 'rgba(19, 71, 117, 0.14)',
    moonFill: '#ffe57f',
    moonCrater: '#f2c14e',
    arcFallback: '#ff7a59',
    labelBg: 'rgba(255, 255, 255, 0.94)',
    labelInk: '#173042',
    labelBorder: 'rgba(26, 86, 135, 0.26)',
  },
  pastel: {
    id: 'pastel',
    label: 'Пастель',
    icon: '🍋',
    isDark: false,
    realisticShading: false,
    bgStops: ['#fff7e8', '#f6f2ff', '#eafaf4'],
    starColor: 'rgba(167, 139, 250, 0.45)',
    haloInner: 'rgba(167, 243, 208, 0.45)',
    haloOuter: 'rgba(167, 243, 208, 0)',
    oceanStops: ['#a9e8f5', '#78cde6', '#56a6cc'],
    oceanSpecular: 'rgba(255, 255, 255, 0.4)',
    oceanShadow: 'rgba(69, 98, 145, 0.2)',
    oceanRimStroke: '#4c6d8c',
    graticuleColor: 'rgba(76, 109, 140, 0.15)',
    waveColor: 'rgba(255, 255, 255, 0.48)',
    coastGlow: 'rgba(255, 244, 214, 0.72)',
    coastStroke: '#4c7566',
    countryPalette: ['#a4e39e', '#86d9b6', '#c5e8a4', '#fde0a6', '#b7dcf7', '#fffdf9'],
    countryBorder: 'rgba(69, 108, 95, 0.42)',
    countryNoteFill: 'rgba(233, 213, 255, 0.48)',
    countryHoverFill: 'rgba(255, 255, 255, 0.42)',
    countryActiveFill: 'rgba(253, 224, 71, 0.52)',
    countryActiveBorder: '#8b5cf6',
    countryLabelInk: '#2f2b45',
    countryLabelHalo: 'rgba(255, 253, 248, 0.9)',
    biomes: {
      meadow: '#9fe29b',
      tropical: '#7ed4a7',
      ice: '#fffdf9',
      desert: '#fde0a6',
    },
    mountainRock: '#a895a1',
    mountainSnow: '#fffdf9',
    treeCrown: '#5ea87d',
    treeTrunk: '#9c7863',
    cloudFill: 'rgba(255, 253, 248, 0.9)',
    cloudShadow: 'rgba(76, 109, 140, 0.11)',
    moonFill: '#fef08a',
    moonCrater: '#facc15',
    arcFallback: '#8b5cf6',
    labelBg: 'rgba(255, 253, 248, 0.95)',
    labelInk: '#2f2b45',
    labelBorder: 'rgba(139, 92, 246, 0.28)',
  },
  night: {
    id: 'night',
    label: 'Ночная',
    icon: '🌙',
    isDark: true,
    realisticShading: false,
    bgStops: ['#121836', '#0c1127', '#1a1538'],
    starColor: 'rgba(254, 240, 138, 0.85)',
    haloInner: 'rgba(99, 214, 255, 0.3)',
    haloOuter: 'rgba(56, 189, 248, 0)',
    oceanStops: ['#244b85', '#173261', '#0e1d40'],
    oceanSpecular: 'rgba(165, 243, 252, 0.18)',
    oceanShadow: 'rgba(5, 9, 24, 0.48)',
    oceanRimStroke: '#67d4f6',
    graticuleColor: 'rgba(148, 210, 255, 0.11)',
    waveColor: 'rgba(147, 224, 255, 0.2)',
    coastGlow: 'rgba(94, 234, 212, 0.25)',
    coastStroke: '#6ee7b7',
    countryPalette: ['#2f8268', '#256c63', '#3b8c6b', '#87764f', '#2e7280', '#b9daf5'],
    countryBorder: 'rgba(134, 239, 172, 0.34)',
    countryNoteFill: 'rgba(56, 189, 248, 0.28)',
    countryHoverFill: 'rgba(125, 211, 252, 0.28)',
    countryActiveFill: 'rgba(250, 204, 21, 0.32)',
    countryActiveBorder: '#38bdf8',
    countryLabelInk: '#f8fafc',
    countryLabelHalo: 'rgba(12, 19, 44, 0.85)',
    biomes: {
      meadow: '#2d7d63',
      tropical: '#246b5c',
      ice: '#cbe6ff',
      desert: '#9c8353',
    },
    mountainRock: '#4b5978',
    mountainSnow: '#dbeafe',
    treeCrown: '#34a374',
    treeTrunk: '#5c4b41',
    cloudFill: 'rgba(226, 240, 255, 0.26)',
    cloudShadow: 'rgba(5, 10, 28, 0.22)',
    moonFill: '#fef08a',
    moonCrater: '#eab308',
    arcFallback: '#38bdf8',
    labelBg: 'rgba(15, 23, 48, 0.92)',
    labelInk: '#f1f5f9',
    labelBorder: 'rgba(103, 212, 246, 0.36)',
  },
};

export const GLOBE_THEME_LIST: readonly GlobeThemePalette[] = [
  GLOBE_THEMES.realistic,
  GLOBE_THEMES.cartoon,
  GLOBE_THEMES.pastel,
  GLOBE_THEMES.night,
];
