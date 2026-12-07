import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(raw: string): string {
  const url = raw.trim();
  return /^(https?:\/\/|\/|mailto:)/i.test(url) ? url : '#';
}

function formatInlineMarkdown(escaped: string): string {
  const codeBlocks: string[] = [];
  let html = escaped.replace(/`([^`\n]+)`/g, (_match, code: string) => {
    codeBlocks.push(`<code>${code}</code>`);
    return `\u0000code${codeBlocks.length - 1}\u0000`;
  });

  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) => {
    return `<a href="${escapeHtml(safeHref(href))}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  return html.replace(/\u0000code(\d+)\u0000/g, (_match, index: string) => codeBlocks[Number(index)] || '');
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
    return this.sanitizer.bypassSecurityTrustHtml(renderNoteMarkdown(value));
  }
}
