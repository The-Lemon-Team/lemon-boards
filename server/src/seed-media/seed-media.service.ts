import { Injectable, Logger } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs/promises';
import { MediaIntegrationService } from '../integrations/media-integration.service';

const SVG_FILENAME = 'lemon-boards-demo.svg';
const WAV_FILENAME = 'lemon-boards-ambient.wav';

/**
 * Generates seed media at runtime (no binary assets in git):
 * a pastel city illustration and a soft ambient chord for the player demo.
 */
@Injectable()
export class SeedMediaService {
  private readonly logger = new Logger(SeedMediaService.name);

  constructor(private readonly media: MediaIntegrationService) {}

  async ensureSeedMedia(): Promise<{ imageUrl: string; audioUrl: string }> {
    const dir = this.media.localMediaDir;
    await fs.mkdir(dir, { recursive: true });
    const imagePath = path.join(dir, SVG_FILENAME);
    const audioPath = path.join(dir, WAV_FILENAME);

    const image = await this.ensureFile(imagePath, () => Buffer.from(buildCitySvg(), 'utf8'));
    const audio = await this.ensureFile(audioPath, () => buildAmbientWav());

    this.logger.log(`Seed media ready (${image ? 'svg' : 'svg:reused'}, ${audio ? 'wav' : 'wav:reused'})`);
    return {
      imageUrl: `/api/media/local/${SVG_FILENAME}`,
      audioUrl: `/api/media/local/${WAV_FILENAME}`,
    };
  }

  private async ensureFile(filePath: string, factory: () => Buffer): Promise<boolean> {
    try {
      const stat = await fs.stat(filePath);
      if (stat.isFile() && stat.size > 0) return false;
    } catch {
      // missing — write below
    }
    await fs.writeFile(filePath, factory());
    return true;
  }
}

function buildCitySvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800" role="img" aria-label="Пастельный город на рассвете">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#FEFCE8"/>
      <stop offset="0.52" stop-color="#F0F9FF"/>
      <stop offset="1" stop-color="#EDE9FE"/>
    </linearGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FDE68A"/>
      <stop offset="1" stop-color="#FDBA74"/>
    </linearGradient>
    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#E0E7FF"/>
      <stop offset="1" stop-color="#C7D2FE"/>
    </linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="18"/></filter>
  </defs>
  <rect width="1200" height="800" fill="url(#sky)"/>
  <circle cx="930" cy="180" r="92" fill="url(#sun)" opacity="0.9"/>
  <circle cx="930" cy="180" r="132" fill="url(#sun)" opacity="0.25" filter="url(#soft)"/>
  <g fill="#FFFFFF" opacity="0.72">
    <ellipse cx="240" cy="180" rx="110" ry="38"/>
    <ellipse cx="320" cy="162" rx="70" ry="30"/>
    <ellipse cx="780" cy="300" rx="130" ry="34"/>
    <ellipse cx="700" cy="288" rx="64" ry="26"/>
  </g>
  <rect y="620" width="1200" height="180" fill="url(#ground)"/>
  <g fill="#C4B5FD" opacity="0.55">
    <rect x="90" y="420" width="120" height="210" rx="14"/>
    <rect x="230" y="360" width="90" height="270" rx="12"/>
    <rect x="340" y="470" width="150" height="160" rx="14"/>
    <rect x="620" y="390" width="110" height="240" rx="12"/>
    <rect x="750" y="450" width="170" height="180" rx="16"/>
    <rect x="950" y="400" width="120" height="230" rx="14"/>
  </g>
  <g fill="#A78BFA" opacity="0.35">
    <rect x="120" y="470" width="18" height="26" rx="4"/>
    <rect x="158" y="470" width="18" height="26" rx="4"/>
    <rect x="120" y="522" width="18" height="26" rx="4"/>
    <rect x="158" y="522" width="18" height="26" rx="4"/>
    <rect x="650" y="440" width="18" height="26" rx="4"/>
    <rect x="688" y="440" width="18" height="26" rx="4"/>
  </g>
  <path d="M0 690 Q 300 640 600 690 T 1200 680 L1200 800 L0 800 Z" fill="#DDD6FE" opacity="0.55"/>
  <text x="60" y="740" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="30" font-weight="700" fill="#4C1D95" opacity="0.75">Lemon Boards · Идеи</text>
</svg>`;
}

function buildAmbientWav(): Buffer {
  const sampleRate = 22050;
  const seconds = 6;
  const total = sampleRate * seconds;
  const data = Buffer.alloc(total * 2);
  const frequencies = [220, 277.18, 329.63, 440];
  const amplitudes = [0.11, 0.08, 0.07, 0.05];

  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const fade = Math.min(1, t / 0.8, (seconds - t) / 1.1);
    const swell = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.12 * t);
    let sample = 0;
    frequencies.forEach((frequency, index) => {
      sample += Math.sin(2 * Math.PI * frequency * t) * amplitudes[index];
    });
    sample *= fade * swell;
    const value = Math.max(-1, Math.min(1, sample));
    data.writeInt16LE(Math.round(value * 32767), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}
