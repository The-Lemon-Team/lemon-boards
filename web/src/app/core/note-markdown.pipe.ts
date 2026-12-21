import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { perfMeasure } from './board-perf-monitor.service';
import { extractYouTubeVideoId, stripTrailingUrlPunctuation } from './youtube.utils';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function safeHref(raw: string): string {
  const url = unescapeBasicEntities(raw).trim();
  return /^(https?:\/\/|\/|mailto:)/i.test(url) ? url : '#';
}

function renderYouTubeChipHtml(href: string, videoId: string, labelHtml: string): string {
  const safeUrl = escapeHtml(safeHref(href));
  const safeId = escapeHtml(videoId);
  return (
    `<a class="yt-chip" href="${safeUrl}" target="_blank" rel="noopener noreferrer" data-yt-id="${safeId}" data-no-drag title="Открыть YouTube видео">` +
    `<span class="yt-chip__play" aria-hidden="true">▶</span>` +
    `<span class="yt-chip__text">${labelHtml}</span>` +
    `</a>`
  );
}

function formatInlineMarkdown(escaped: string): string {
  const tokens: string[] = [];
  const stash = (html: string): string => {
    tokens.push(html);
    return `\u0000tok${tokens.length - 1}\u0000`;
  };

  let html = escaped.replace(/`([^`\n]+)`/g, (_match, code: string) => stash(`<code>${code}</code>`));

  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) => {
    const rawHref = unescapeBasicEntities(href);
    const yt = extractYouTubeVideoId(rawHref);
    if (yt) {
      return stash(renderYouTubeChipHtml(rawHref, yt.videoId, label));
    }
    return stash(
      `<a href="${escapeHtml(safeHref(href))}" target="_blank" rel="noopener noreferrer" data-no-drag>${label}</a>`,
    );
  });

  html = html.replace(/https?:\/\/[^\s<>"')\]`\u0000]+/gi, (matchedUrl: string) => {
    const raw = unescapeBasicEntities(matchedUrl);
    const { url, trailing } = stripTrailingUrlPunctuation(raw);
    const safeUrl = safeHref(url);
    if (safeUrl === '#') return matchedUrl;
    const yt = extractYouTubeVideoId(safeUrl);
    if (yt) {
      return stash(renderYouTubeChipHtml(safeUrl, yt.videoId, `YouTube · ${escapeHtml(yt.videoId)}`)) + escapeHtml(trailing);
    }
    const shortLabel = safeUrl.replace(/^https?:\/\/(?:www\.)?/i, '').slice(0, 48);
    const suffix = safeUrl.replace(/^https?:\/\/(?:www\.)?/i, '').length > 48 ? '…' : '';
    return (
      stash(
        `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" data-no-drag>${escapeHtml(shortLabel + suffix)}</a>`,
      ) + escapeHtml(trailing)
    );
  });

  html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  return html.replace(/\u0000tok(\d+)\u0000/g, (_match, index: string) => tokens[Number(index)] || '');
}

/**
 * Tiny, XSS-safe Markdown subset for note bodies: headings, lists, **bold**, `code`, [link](url).
 * Everything is escaped before the whitelisted transforms are applied.
 */
export function renderNoteMarkdown(value: string | null | undefined): string {
  if (!value) return '';
  const lines = escapeHtml(value).split('\n');
  const out: string[] = [];
  let listItems: string[] = [];

  const flushList = () => {
    if (!listItems.length) return;
    out.push(`<ul>${listItems.map((item) => `<li>${item}</li>`).join('')}</ul>`);
    listItems = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const tag = headingMatch[1].length <= 2 ? 'h3' : 'h4';
      out.push(`<${tag}>${formatInlineMarkdown(headingMatch[2])}</${tag}>`);
      continue;
    }
    const listMatch = line.match(/^[-*]\s+(.+)$/);
    if (listMatch) {
      listItems.push(formatInlineMarkdown(listMatch[1]));
      continue;
    }
    flushList();
    out.push(formatInlineMarkdown(line));
  }
  flushList();
  return out.join('<br />').replace(/(<\/(?:h3|h4|ul)>)<br \/>/g, '$1');
}

@Pipe({ name: 'noteMarkdown', standalone: true, pure: true })
export class NoteMarkdownPipe implements PipeTransform {
  constructor(private readonly sanitizer: DomSanitizer) {}

  transform(value: string | null | undefined): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(
      perfMeasure('pipe.noteMarkdown', () => renderNoteMarkdown(value)),
    );
  }
}
