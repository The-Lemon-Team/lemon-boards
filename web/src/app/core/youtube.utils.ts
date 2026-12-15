export interface YouTubeVideoLink {
  videoId: string;
  url: string;
  label: string;
  startSeconds: number | null;
}

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const BARE_URL_RE = /https?:\/\/[^\s<>"')\]`]+/gi;
const MD_LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi;

function parseYouTubeStartSeconds(raw: string | null): number | null {
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    const secs = Number(raw);
    return secs > 0 ? secs : null;
  }
  const match = raw.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
  if (!match) return null;
  const total =
    Number(match[1] || 0) * 3600 +
    Number(match[2] || 0) * 60 +
    Number(match[3] || 0);
  return total > 0 ? total : null;
}

export function extractYouTubeVideoId(rawUrl: string | null | undefined): {
  videoId: string;
  startSeconds: number | null;
} | null {
  if (!rawUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') {
    id = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] === 'watch') {
      id = parsed.searchParams.get('v');
    } else if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v') {
      id = parts[1] ?? null;
    }
  }
  if (!id || !YT_ID_RE.test(id)) return null;
  const startSeconds = parseYouTubeStartSeconds(
    parsed.searchParams.get('t') ?? parsed.searchParams.get('start'),
  );
  return { videoId: id, startSeconds };
}

export function youTubeThumbUrl(videoId: string, quality: 'mqdefault' | 'hqdefault' = 'hqdefault'): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/${quality}.jpg`;
}

export function youTubeEmbedUrl(videoId: string, startSeconds?: number | null): string {
  const params = new URLSearchParams({ autoplay: '1', rel: '0' });
  if (startSeconds && startSeconds > 0) {
    params.set('start', String(startSeconds));
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}

function cleanLineLabel(lineWithoutUrl: string, fallbackId: string): string {
  const cleaned = lineWithoutUrl
    .replace(/^[\s•\-*\d.)]+/, '')
    .replace(/[—–:\-|]+$/g, '')
    .replace(/^[^\p{L}\p{N}]+/u, (lead) => (lead.length <= 4 ? '' : lead))
    .trim();
  if (cleaned.length >= 2) {
    return cleaned.slice(0, 72);
  }
  return `YouTube · ${fallbackId}`;
}

export function stripTrailingUrlPunctuation(rawUrl: string): { url: string; trailing: string } {
  const match = rawUrl.match(/^(.*?)([.,!?;:]+)$/);
  if (!match) return { url: rawUrl, trailing: '' };
  return { url: match[1], trailing: match[2] };
}

/**
 * Extracts deduplicated YouTube links from note text (Markdown + bare URLs) and optional linkUrl.
 */
export function extractYouTubeLinks(
  content: string | null | undefined,
  extraLinkUrl?: string | null,
  extraLinkTitle?: string | null,
): YouTubeVideoLink[] {
  const seen = new Set<string>();
  const results: YouTubeVideoLink[] = [];

  const pushVideo = (rawUrl: string, labelCandidate?: string) => {
    const { url } = stripTrailingUrlPunctuation(rawUrl);
    const parsed = extractYouTubeVideoId(url);
    if (!parsed || seen.has(parsed.videoId)) return;
    seen.add(parsed.videoId);
    results.push({
      videoId: parsed.videoId,
      url,
      label: labelCandidate?.trim() || `YouTube · ${parsed.videoId}`,
      startSeconds: parsed.startSeconds,
    });
  };

  if (content) {
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      let lineRemainder = line;
      MD_LINK_RE.lastIndex = 0;
      let mdMatch: RegExpExecArray | null;
      while ((mdMatch = MD_LINK_RE.exec(line)) !== null) {
        const label = mdMatch[1].trim();
        const url = mdMatch[2].trim();
        if (extractYouTubeVideoId(url)) {
          pushVideo(url, label);
          lineRemainder = lineRemainder.replace(mdMatch[0], '');
        }
      }

      BARE_URL_RE.lastIndex = 0;
      let urlMatch: RegExpExecArray | null;
      const lineUrls: string[] = [];
      while ((urlMatch = BARE_URL_RE.exec(lineRemainder)) !== null) {
        lineUrls.push(urlMatch[0]);
      }
      if (lineUrls.length) {
        let stripped = lineRemainder;
        for (const u of lineUrls) {
          stripped = stripped.replace(u, '');
        }
        const sharedLabel = lineUrls.length === 1 ? cleanLineLabel(stripped, '') : '';
        for (const raw of lineUrls) {
          const parsed = extractYouTubeVideoId(stripTrailingUrlPunctuation(raw).url);
          if (parsed) {
            pushVideo(raw, sharedLabel || cleanLineLabel('', parsed.videoId));
          }
        }
      }
    }
  }

  if (extraLinkUrl) {
    pushVideo(extraLinkUrl, extraLinkTitle?.trim() || undefined);
  }

  return results;
}
