import type { GeoJSONSourceSpecification, StyleSpecification } from 'maplibre-gl';
import { GlobeArcPair } from './globe-notes.utils';
import { buildSpbCentralGeoJson, buildSpbCityGeoJson } from './globe-spb-data';
import { GlobeThemeId } from './globe-themes';

const STYLE_URLS: Record<'voyager' | 'positron' | 'dark', string> = {
  voyager: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
  positron: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
};

const styleCache = new Map<string, StyleSpecification>();

function pickStyleKey(themeId: GlobeThemeId): 'voyager' | 'positron' | 'dark' {
  if (themeId === 'night') return 'dark';
  if (themeId === 'realistic') return 'positron';
  return 'voyager';
}

function buildFallbackStyle(themeId: GlobeThemeId): StyleSpecification {
  const dark = themeId === 'night' || themeId === 'realistic';
  return {
    version: 8,
    sources: {},
    layers: [
      {
        id: 'fallback-bg',
        type: 'background',
        paint: { 'background-color': dark ? '#0b182e' : '#cfefff' },
      },
    ],
  };
}

/** Fetches and caches a CARTO vector style with graceful offline fallback. */
export async function loadMaplibreBasemap(themeId: GlobeThemeId): Promise<{
  style: StyleSpecification;
  offlineFallback: boolean;
}> {
  const key = pickStyleKey(themeId);
  let base = styleCache.get(key);
  let offlineFallback = false;
  if (!base) {
    try {
      const res = await fetch(STYLE_URLS[key], { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      base = (await res.json()) as StyleSpecification;
      styleCache.set(key, base);
    } catch {
      offlineFallback = true;
      base = buildFallbackStyle(themeId);
    }
  }
  const cloned = structuredClone(base);
  if (!offlineFallback) {
    tuneCartoThemeLayers(cloned, themeId);
  }
  return { style: cloned, offlineFallback };
}

function tuneCartoThemeLayers(style: StyleSpecification, themeId: GlobeThemeId): void {
  const layers = style.layers ?? [];
  for (const layer of layers) {
    if (!layer.paint || typeof layer.paint !== 'object') continue;
    const paint = layer.paint as Record<string, unknown>;
    if (themeId === 'cartoon' || themeId === 'pastel') {
      if (layer.id === 'water' && layer.type === 'fill') {
        paint['fill-color'] = themeId === 'cartoon' ? '#63ccf4' : '#9ee2f7';
      }
      if ((layer.id.includes('park') || layer.id.includes('landcover')) && layer.type === 'fill') {
        paint['fill-color'] = themeId === 'cartoon' ? '#a6e89b' : '#cdeed6';
      }
      if (layer.id === 'building-top' && layer.type === 'fill') {
        paint['fill-color'] = themeId === 'cartoon' ? '#f5e4c8' : '#f4eee8';
      }
    } else if (themeId === 'realistic') {
      if (layer.id === 'water' && layer.type === 'fill') {
        paint['fill-color'] = '#8dc3e6';
      }
      if (layer.id === 'building-top' && layer.type === 'fill') {
        paint['fill-color'] = '#d5dde8';
      }
    }
  }
}

export function buildSpbArcsGeoJson(
  arcs: readonly GlobeArcPair[],
  activePinId: string | null = null,
): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: arcs.map((a) => ({
      type: 'Feature',
      properties: { active: a.from.id === activePinId || a.to.id === activePinId ? 1 : 0 },
      geometry: {
        type: 'LineString',
        coordinates: [
          [a.from.lon, a.from.lat],
          [a.to.lon, a.to.lat],
        ],
      },
    })),
  };
}

/** Appends city contour, 1st district polygon and note arc sources/layers onto a MapLibre style. */
export function appendSpbOverlayToStyle(
  style: StyleSpecification,
  opts: {
    themeId: GlobeThemeId;
    showDistrictPolygon: boolean;
    districtHighlighted: boolean;
    arcs: readonly GlobeArcPair[];
    activePinId: string | null;
  },
): StyleSpecification {
  const dark = opts.themeId === 'night';
  const cityLineColor =
    opts.themeId === 'realistic'
      ? '#0369a1'
      : dark
        ? '#5eead4'
        : '#155e46';
  const districtStroke = dark ? '#38bdf8' : opts.themeId === 'realistic' ? '#d97706' : '#c2410c';
  const districtFillOpacity = !opts.showDistrictPolygon ? 0 : opts.districtHighlighted ? 0.34 : 0.2;

  style.sources = {
    ...style.sources,
    'spb-city-src': { type: 'geojson', data: buildSpbCityGeoJson() },
    'spb-central-src': { type: 'geojson', data: buildSpbCentralGeoJson() },
    'spb-arcs-src': { type: 'geojson', data: buildSpbArcsGeoJson(opts.arcs, opts.activePinId) },
  };

  style.layers = [
    ...(style.layers ?? []),
    {
      id: 'spb-city-fill',
      type: 'fill',
      source: 'spb-city-src',
      paint: {
        'fill-color': dark ? '#38bdf8' : '#0ea5e9',
        'fill-opacity': 0.04,
      },
    },
    {
      id: 'spb-city-glow',
      type: 'line',
      source: 'spb-city-src',
      paint: {
        'line-color': dark ? '#2dd4bf' : '#fef08a',
        'line-width': 6,
        'line-opacity': 0.45,
      },
    },
    {
      id: 'spb-city-line',
      type: 'line',
      source: 'spb-city-src',
      paint: {
        'line-color': cityLineColor,
        'line-width': 2.5,
      },
    },
    {
      id: 'spb-central-fill',
      type: 'fill',
      source: 'spb-central-src',
      paint: {
        'fill-color': dark ? '#38bdf8' : '#f59e0b',
        'fill-opacity': districtFillOpacity,
      },
    },
    {
      id: 'spb-central-line',
      type: 'line',
      source: 'spb-central-src',
      paint: {
        'line-color': districtStroke,
        'line-width': opts.showDistrictPolygon ? (opts.districtHighlighted ? 3.5 : 2.5) : 0,
      },
    },
    {
      id: 'spb-arcs-line',
      type: 'line',
      source: 'spb-arcs-src',
      paint: {
        'line-color': ['case', ['==', ['get', 'active'], 1], '#f59e0b', '#0ea5e9'],
        'line-width': ['case', ['==', ['get', 'active'], 1], 3, 2],
        'line-dasharray': [2, 2],
      },
    },
  ];
  return style;
}
