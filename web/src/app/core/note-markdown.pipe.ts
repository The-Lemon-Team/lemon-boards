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

/**
 * Tiny, XSS-safe Markdown subset for note bodies: **bold**, `code`, [link](url), line breaks.
 * Everything is escaped before the whitelisted inline transforms are applied.
 */
export function renderNoteMarkdown(value: string | null | undefined): string {
  if (!value) return '';
  const codeBlocks: string[] = [];
  let html = escapeHtml(value).replace(/`([^`\n]+)`/g, (_match, code: string) => {
    codeBlocks.push(`<code>${code}</code>`);
    return `\u0000code${codeBlocks.length - 1}\u0000`;
  });

  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) => {
    return `<a href="${escapeHtml(safeHref(href))}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\u0000code(\d+)\u0000/g, (_match, index: string) => codeBlocks[Number(index)] || '');
  return html.replace(/\n/g, '<br />');
}

@Pipe({ name: 'noteMarkdown', standalone: true, pure: true })
export class NoteMarkdownPipe implements PipeTransform {
  constructor(private readonly sanitizer: DomSanitizer) {}

  transform(value: string | null | undefined): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(renderNoteMarkdown(value));
  }
}
