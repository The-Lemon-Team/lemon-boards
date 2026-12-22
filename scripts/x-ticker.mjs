#!/usr/bin/env node
/**
 * x-ticker.mjs — Fetch hourly X (Twitter) trends from trends24.in
 * (with optional HTTP/SOCKS5 proxy fallback) and optionally publish
 * hourly snapshots to a Lemon Boards board via MCP (`boards_post_note`).
 *
 * Usage examples:
 *   node scripts/x-ticker.mjs --date 2026-12-22
 *   node scripts/x-ticker.mjs --date 2026-12-22 --hour 15 --top 20
 *   node scripts/x-ticker.mjs --region united-states --json
 *   node scripts/x-ticker.mjs --proxy http://127.0.0.1:10809 --post --slug dna-tiker-x
 *   node scripts/x-ticker.mjs --post --dry-run
 */

import { execFileSync } from 'node:child_process';

const DEFAULTS = {
  region: 'worldwide',
  tzOffsetHours: 3, // MSK (UTC+3)
  top: 15,
  apiBase: 'http://192.168.1.100:3060/api',
  slug: 'dna-tiker-x',
  actorId: 'actor-ansy',
  workstationUser: 'ПК-1',
  fallbackProxy: 'http://127.0.0.1:10809',
};

function parseArgs(argv) {
  const opts = {
    region: DEFAULTS.region,
    tz: DEFAULTS.tzOffsetHours,
    top: DEFAULTS.top,
    date: null,
    hours: null,
    proxy: null,
    json: false,
    post: false,
    dryRun: false,
    slug: DEFAULTS.slug,
    api: DEFAULTS.apiBase,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--post') opts.post = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--region' && argv[i + 1]) opts.region = argv[++i].toLowerCase();
    else if (arg === '--tz' && argv[i + 1]) opts.tz = Number(argv[++i]);
    else if (arg === '--top' && argv[i + 1]) opts.top = Math.max(1, Math.min(50, Number(argv[++i]) || 15));
    else if (arg === '--date' && argv[i + 1]) opts.date = argv[++i];
    else if ((arg === '--hour' || arg === '--hours') && argv[i + 1]) {
      opts.hours = argv[++i].split(',').map((h) => h.trim().padStart(2, '0'));
    } else if (arg === '--proxy' && argv[i + 1]) opts.proxy = argv[++i];
    else if (arg === '--slug' && argv[i + 1]) opts.slug = argv[++i];
    else if (arg === '--api' && argv[i + 1]) opts.api = argv[++i].replace(/\/+$/, '');
  }
  return opts;
}

function decodeHtml(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function fetchHtmlWithCurl(url, proxyUrl) {
  const args = ['-sS', '-L', '--max-time', '15', '-H', 'User-Agent: Mozilla/5.0'];
  if (proxyUrl) args.push('-x', proxyUrl);
  args.push(url);
  return execFileSync('curl.exe', args, { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
}

async function fetchTrendsHtml(region, proxyUrl) {
  const path = region === 'worldwide' || !region ? '' : `${encodeURIComponent(region)}/`;
  const url = `https://trends24.in/${path}`;

  if (proxyUrl) {
    return { url, via: proxyUrl, html: fetchHtmlWithCurl(url, proxyUrl) };
  }

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { url, via: 'direct', html: await res.text() };
  } catch (directErr) {
    // Automatic fallback to local proxy if direct connection fails
    try {
      const html = fetchHtmlWithCurl(url, DEFAULTS.fallbackProxy);
      return { url, via: DEFAULTS.fallbackProxy, html };
    } catch (proxyErr) {
      throw new Error(
        `Failed to fetch ${url} (direct: ${directErr.message}; proxy ${DEFAULTS.fallbackProxy}: ${proxyErr.message})`,
      );
    }
  }
}

function toLocalParts(epochSeconds, tzOffsetHours) {
  const shifted = new Date((epochSeconds + tzOffsetHours * 3600) * 1000);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const min = String(shifted.getUTCMinutes()).padStart(2, '0');
  return {
    dateKey: `${yyyy}-${mm}-${dd}`,
    dateRu: `${dd}.${mm}.${yyyy}`,
    hour: hh,
    time: `${hh}:${min}`,
    utcIso: new Date(epochSeconds * 1000).toISOString(),
  };
}

function parseTrends24Html(html, tzOffsetHours) {
  const slots = [];
  const cardRe =
    /<div class=list-container><h3 class=title data-timestamp=([0-9.]+)>([^<]+)<\/h3><ol class=trend-card__list>([\s\S]*?)<\/ol>/g;
  const itemRe =
    /<li[^>]*><span class=trend-name><a href="([^"]+)" class=trend-link>([^<]+)<\/a><span class=tweet-count data-count="?(\d*)"?>([^<]*)<\/span>/g;

  let cardMatch;
  while ((cardMatch = cardRe.exec(html)) !== null) {
    const epoch = Number(cardMatch[1]);
    const listHtml = cardMatch[3];
    const items = [];
    let itemMatch;
    let rank = 1;
    while ((itemMatch = itemRe.exec(listHtml)) !== null) {
      items.push({
        rank: rank++,
        name: decodeHtml(itemMatch[2].trim()),
        url: decodeHtml(itemMatch[1]),
        count: itemMatch[3] ? Number(itemMatch[3]) : null,
        countLabel: itemMatch[4] ? itemMatch[4].trim() : null,
      });
    }
    const local = toLocalParts(epoch, tzOffsetHours);
    slots.push({
      epoch,
      ...local,
      items,
    });
  }

  return slots.sort((a, b) => a.epoch - b.epoch);
}

function sanitizeTag(raw) {
  const cleaned = raw
    .replace(/^#+/, '')
    .replace(/[\s/]+/g, '-')
    .replace(/[^\p{L}\p{N}_-]+/gu, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned.length >= 2 ? cleaned : null;
}

function buildNotePayload(slot, opts, slotIndexInDay) {
  const topItems = slot.items.slice(0, opts.top);
  const tzLabel = opts.tz === 3 ? 'MSK' : `UTC${opts.tz >= 0 ? '+' : ''}${opts.tz}`;
  const regionLabel = opts.region === 'worldwide' ? 'Worldwide' : opts.region;

  const flatLine = topItems
    .map((it) => {
      const label = it.name.startsWith('#') ? it.name : `#${it.name}`;
      return it.countLabel ? `\`${label}\` (${it.countLabel})` : `\`${label}\``;
    })
    .join(' ');

  const rankedLines = topItems.map((it) => {
    const vol = it.countLabel ? ` — **${it.countLabel}**` : '';
    return `${it.rank}. [${it.name}](${it.url})${vol}`;
  });

  const content = [
    `**Пульс X-тикера · ${regionLabel} (${slot.dateRu} · ${slot.time} ${tzLabel}):**`,
    flatLine,
    '',
    `**Топ-${topItems.length} трендов часа (источник: trends24.in, UTC ${slot.utcIso.slice(11, 16)}):**`,
    ...rankedLines,
  ].join('\n');

  // CreateNoteDto enforces max 12 tags
  const tagSet = new Set();
  for (const it of topItems) {
    if (tagSet.size >= 10) break;
    const t = sanitizeTag(it.name);
    if (t) tagSet.add(t);
  }
  tagSet.add('x-ticker');
  tagSet.add(`snapshot-${slot.dateKey}`);

  // Bounded grid layout inside canvas (280..1720 x 260..920)
  const col = slotIndexInDay % 5;
  const row = Math.floor(slotIndexInDay / 5) % 4;
  const x = 320 + col * 330;
  const y = 300 + row * 210;

  const hourNum = Number(slot.hour);
  const accentColor =
    hourNum >= 6 && hourNum < 12 ? 'sky' : hourNum >= 12 && hourNum < 18 ? 'mint' : 'lavender';
  const statusEmoji =
    hourNum >= 6 && hourNum < 12 ? '🌅' : hourNum >= 12 && hourNum < 18 ? '⚡' : '🌙';

  return {
    slug: opts.slug,
    x,
    y,
    title: `${statusEmoji} X Ticker ${regionLabel} (${slot.dateRu} · ${slot.time})`,
    content,
    style: 'MESSAGE',
    semanticType: 'thought',
    dateKey: slot.dateKey,
    time: slot.time,
    accentColor,
    tags: Array.from(tagSet).slice(0, 12),
    actorId: DEFAULTS.actorId,
    workstationUser: DEFAULTS.workstationUser,
    statusEmoji,
    isPinned: false,
    isFavorite: false,
  };
}

async function fetchExistingNoteTimes(apiBase, slug, dateKey) {
  const res = await fetch(`${apiBase}/boards/${encodeURIComponent(slug)}/notes?dateKey=${dateKey}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`GET notes failed (${res.status}) for ${slug} ${dateKey}`);
  const notes = await res.json();
  return new Set((Array.isArray(notes) ? notes : []).map((n) => `${n.dateKey}|${n.time}`));
}

async function postNoteViaMcp(apiBase, noteArgs) {
  const res = await fetch(`${apiBase}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `${noteArgs.dateKey}-${noteArgs.time}`,
      method: 'tools/call',
      params: { name: 'boards_post_note', arguments: noteArgs },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`MCP HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`MCP error: ${JSON.stringify(data.error)}`);
  return data.result?.structuredContent ?? data.result;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/x-ticker.mjs [options]',
        '  --region <slug>   worldwide (default), united-states, united-kingdom, japan, ...',
        '  --date YYYY-MM-DD Filter slots by local date (in --tz)',
        '  --hour HH[,HH]    Filter slots by local hour(s), e.g. --hour 15 or --hours 09,14,21',
        '  --tz <hours>      Timezone offset from UTC (default: 3 = MSK)',
        '  --top <N>         Trends per slot (default: 15, max: 50)',
        '  --proxy <url>     Explicit proxy, e.g. http://127.0.0.1:10809 or socks5h://127.0.0.1:10808',
        '  --json            Output raw parsed JSON',
        '  --post            Publish filtered slots to Lemon Boards via MCP (idempotent)',
        '  --slug <slug>     Target board slug (default: dna-tiker-x)',
        '  --api <url>       Lemon Boards API base (default: http://192.168.1.100:3060/api)',
        '  --dry-run         Show what --post would publish without writing',
      ].join('\n'),
    );
    return;
  }

  const { url, via, html } = await fetchTrendsHtml(opts.region, opts.proxy);
  let slots = parseTrends24Html(html, opts.tz);

  if (opts.date) {
    slots = slots.filter((s) => s.dateKey === opts.date);
  }
  if (opts.hours) {
    slots = slots.filter((s) => opts.hours.includes(s.hour));
  }

  if (opts.json) {
    console.log(JSON.stringify({ source: url, via, count: slots.length, slots }, null, 2));
    return;
  }

  console.log(`Source: ${url} (via ${via}) | Matched slots: ${slots.length}`);

  if (!opts.post) {
    for (const s of slots) {
      const preview = s.items
        .slice(0, Math.min(opts.top, 8))
        .map((it) => (it.countLabel ? `${it.name} (${it.countLabel})` : it.name))
        .join(', ');
      console.log(`  [${s.dateKey} ${s.time}] (${s.items.length} trends): ${preview}`);
    }
    return;
  }

  // Group by dateKey to check existing notes once per date
  const dates = [...new Set(slots.map((s) => s.dateKey))];
  const existingKeys = new Set();
  for (const d of dates) {
    const set = await fetchExistingNoteTimes(opts.api, opts.slug, d);
    for (const k of set) existingKeys.add(k);
  }

  const perDayIndex = new Map();
  let created = 0;
  let skipped = 0;

  for (const s of slots) {
    const key = `${s.dateKey}|${s.time}`;
    const idx = perDayIndex.get(s.dateKey) ?? 0;
    perDayIndex.set(s.dateKey, idx + 1);

    if (existingKeys.has(key)) {
      skipped += 1;
      console.log(`  SKIP (exists): ${key}`);
      continue;
    }

    const noteArgs = buildNotePayload(s, opts, idx);
    if (opts.dryRun) {
      console.log(`  DRY-RUN: ${noteArgs.dateKey} ${noteArgs.time} | ${noteArgs.title} | tags=${noteArgs.tags.length}`);
      continue;
    }

    const res = await postNoteViaMcp(opts.api, noteArgs);
    created += 1;
    console.log(`  POSTED: ${noteArgs.dateKey} ${noteArgs.time} | id=${res?.id ?? 'ok'} | ${noteArgs.title}`);
  }

  console.log(`Done: created=${created}, skipped=${skipped}, total=${slots.length}`);
}

main().catch((err) => {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
});
