import { VillageWeatherSnapshot, WeatherConditionId } from './globe-village-weather.service';

interface WeatherParticle {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
  depth: number;
}

interface WaterRipple {
  x: number;
  y: number;
  age: number;
  maxRadius: number;
  life: number;
}

export interface WeatherAtmosphereStyle {
  readonly isSnowy: boolean;
  readonly isWet: boolean;
  readonly isFoggy: boolean;
  readonly isSunny: boolean;
  readonly landTint: string | null;
  readonly waterTint: string | null;
  readonly iceSheenAlpha: number;
}

export function getWeatherAtmosphereStyle(weather: VillageWeatherSnapshot): WeatherAtmosphereStyle {
  const c = weather.condition;
  const isSnowy = c === 'snow' || weather.temperatureC <= -2;
  const isWet = c === 'rain' || c === 'drizzle' || c === 'storm';
  const isFoggy = c === 'fog';
  const isSunny = c === 'clear' || c === 'partly-cloudy';
  return {
    isSnowy,
    isWet,
    isFoggy,
    isSunny,
    landTint: isSnowy
      ? 'rgba(235, 246, 255, 0.34)'
      : c === 'storm'
        ? 'rgba(15, 23, 42, 0.24)'
        : isWet
          ? 'rgba(15, 40, 58, 0.13)'
          : isFoggy
            ? 'rgba(226, 236, 244, 0.28)'
            : null,
    waterTint: isSnowy
      ? 'rgba(219, 239, 255, 0.42)'
      : isWet
        ? 'rgba(14, 58, 86, 0.22)'
        : null,
    iceSheenAlpha: weather.temperatureC <= -1 ? 0.38 : weather.temperatureC <= 1 ? 0.18 : 0,
  };
}

/** Zero-GC particle & atmosphere renderer for live 2D village weather (snow, rain, storm, fog, clouds, sun). */
export class GlobeVillageWeatherFx {
  private readonly particles: WeatherParticle[] = [];
  private readonly ripples: WaterRipple[] = [];
  private lastTick = 0;
  private lastCondition: WeatherConditionId | null = null;

  constructor() {
    for (let i = 0; i < 180; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.55 + Math.random() * 0.9,
        size: 0.6 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        depth: 0.4 + Math.random() * 0.6,
      });
    }
    for (let i = 0; i < 24; i++) {
      this.ripples.push({
        x: Math.random(),
        y: Math.random(),
        age: Math.random() * 1.6,
        maxRadius: 10 + Math.random() * 14,
        life: 1.1 + Math.random() * 0.8,
      });
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    now: number,
    weather: VillageWeatherSnapshot,
    isDark: boolean,
  ): void {
    const dt = this.lastTick ? Math.min(0.05, (now - this.lastTick) / 1000) : 0.016;
    this.lastTick = now;

    if (this.lastCondition !== weather.condition) {
      this.lastCondition = weather.condition;
    }

    const c = weather.condition;
    if (c === 'clear') {
      this.drawSunRays(ctx, width, height, now, isDark);
      this.drawCloudShadows(ctx, width, height, now, 3, 0.06);
      return;
    }
    if (c === 'partly-cloudy') {
      this.drawCloudShadows(ctx, width, height, now, 5, 0.1);
      return;
    }
    if (c === 'cloudy') {
      this.drawCloudShadows(ctx, width, height, now, 8, 0.15);
      return;
    }
    if (c === 'fog') {
      this.drawFogBands(ctx, width, height, now, isDark);
      return;
    }
    if (c === 'snow') {
      this.drawSnow(ctx, width, height, dt, now, weather.windSpeedKmh, isDark);
      return;
    }
    if (c === 'drizzle' || c === 'rain' || c === 'storm') {
      this.drawRain(ctx, width, height, dt, now, weather.windSpeedKmh, c, isDark);
    }
  }

  private drawSunRays(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    now: number,
    isDark: boolean,
  ): void {
    if (isDark) return;
    const pulse = 0.08 + Math.sin(now * 0.0012) * 0.025;
    const grad = ctx.createRadialGradient(w * 0.86, h * 0.1, 10, w * 0.86, h * 0.1, Math.max(w, h) * 0.55);
    grad.addColorStop(0, `rgba(255, 244, 186, ${pulse * 2.2})`);
    grad.addColorStop(0.45, `rgba(253, 224, 71, ${pulse * 0.7})`);
    grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private drawCloudShadows(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    now: number,
    count: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.fillStyle = `rgba(30, 58, 95, ${alpha})`;
    for (let i = 0; i < count; i++) {
      const span = w + 420;
      const cx = (((now * (0.012 + (i % 3) * 0.004) + i * 290) % span) - 210);
      const cy = ((i * 157 + 90) % Math.max(220, h - 80)) + 40;
      const rx = 110 + (i % 3) * 42;
      const ry = 42 + (i % 2) * 18;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFogBands(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    now: number,
    isDark: boolean,
  ): void {
    ctx.save();
    const base = isDark ? '148, 175, 204' : '240, 248, 255';
    for (let i = 0; i < 6; i++) {
      const y = (h / 6) * i + Math.sin(now * 0.0005 + i * 1.4) * 28;
      const xShift = Math.cos(now * 0.0004 + i * 2.1) * 90;
      const grad = ctx.createRadialGradient(
        w * (0.25 + (i % 3) * 0.25) + xShift,
        y,
        24,
        w * (0.25 + (i % 3) * 0.25) + xShift,
        y,
        w * 0.42,
      );
      grad.addColorStop(0, `rgba(${base}, 0.32)`);
      grad.addColorStop(0.55, `rgba(${base}, 0.14)`);
      grad.addColorStop(1, `rgba(${base}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  private drawSnow(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    now: number,
    windKmh: number,
    isDark: boolean,
  ): void {
    ctx.save();
    // Subtle frosty atmospheric rim
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(224, 242, 254, 0)');
    vig.addColorStop(1, isDark ? 'rgba(186, 230, 253, 0.16)' : 'rgba(224, 242, 254, 0.32)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    const windNorm = Math.min(0.18, Math.max(0.02, windKmh / 140));
    const count = 145;
    for (let i = 0; i < count; i++) {
      const p = this.particles[i];
      p.y += dt * (0.075 + p.speed * 0.08) * p.depth;
      p.x += dt * (windNorm * p.depth + Math.sin(now * 0.0018 + p.phase) * 0.025);
      if (p.y > 1.04) {
        p.y = -0.04;
        p.x = Math.random();
      }
      if (p.x > 1.04) p.x -= 1.08;
      if (p.x < -0.04) p.x += 1.08;

      const px = p.x * w;
      const py = p.y * h;
      const r = (1.6 + p.size * 2.1) * p.depth;
      ctx.fillStyle = isDark
        ? `rgba(241, 249, 255, ${0.42 + p.depth * 0.48})`
        : `rgba(255, 255, 255, ${0.55 + p.depth * 0.4})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      if (r > 2.8) {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawRain(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    now: number,
    windKmh: number,
    kind: 'drizzle' | 'rain' | 'storm',
    isDark: boolean,
  ): void {
    ctx.save();
    // Atmospheric rain wash
    ctx.fillStyle =
      kind === 'storm'
        ? 'rgba(15, 23, 42, 0.22)'
        : kind === 'rain'
          ? 'rgba(15, 35, 58, 0.1)'
          : 'rgba(30, 58, 95, 0.05)';
    ctx.fillRect(0, 0, w, h);

    // Subtle periodic lightning flash in storm mode
    if (kind === 'storm') {
      const cycle = (now * 0.001) % 7.5;
      if (cycle < 0.14 || (cycle > 0.22 && cycle < 0.3)) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.24)';
        ctx.fillRect(0, 0, w, h);
      }
    }

    const count = kind === 'storm' ? 180 : kind === 'rain' ? 135 : 75;
    const speedMult = kind === 'storm' ? 1.45 : kind === 'rain' ? 1.05 : 0.72;
    const slantX = -(0.12 + Math.min(0.28, windKmh / 95));
    const lenBase = kind === 'storm' ? 22 : kind === 'rain' ? 16 : 10;

    ctx.lineCap = 'round';
    ctx.strokeStyle = isDark ? 'rgba(186, 230, 253, 0.52)' : 'rgba(56, 134, 188, 0.48)';
    ctx.lineWidth = kind === 'storm' ? 1.45 : 1.15;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const p = this.particles[i];
      p.y += dt * (0.62 + p.speed * 0.52) * speedMult * p.depth;
      p.x += dt * slantX * speedMult * p.depth;
      if (p.y > 1.05) {
        p.y = -0.05;
        p.x = Math.random() * 1.15;
      }
      if (p.x < -0.08) p.x += 1.16;
      const sx = p.x * w;
      const sy = p.y * h;
      const len = lenBase * p.depth;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + slantX * len * 1.6, sy + len);
    }
    ctx.stroke();

    // Expanding raindrop ripples on puddles/water
    const rippleCount = kind === 'drizzle' ? 10 : 22;
    for (let i = 0; i < rippleCount; i++) {
      const r = this.ripples[i];
      r.age += dt;
      if (r.age >= r.life) {
        r.age = 0;
        r.x = 0.08 + Math.random() * 0.84;
        r.y = 0.14 + Math.random() * 0.76;
      }
      const prog = r.age / r.life;
      const alpha = (1 - prog) * 0.36;
      const rad = 2 + prog * r.maxRadius;
      ctx.strokeStyle = isDark ? `rgba(186, 230, 253, ${alpha})` : `rgba(255, 255, 255, ${alpha * 1.15})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(r.x * w, r.y * h, rad, rad * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
