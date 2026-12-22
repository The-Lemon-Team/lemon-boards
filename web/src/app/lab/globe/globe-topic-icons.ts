import { AccentColor, BoardNoteView, NOTE_ACCENT_TOKENS } from '@lemon/boards-sdk';
import { NOTE_STYLE_META } from '../../core/board-style.utils';

export interface GlobeTopicMeta {
  icon: string;
  category: string;
  accent: AccentColor;
  color: string;
  accentBg: string;
}

interface TopicRule {
  pattern: RegExp;
  icon: string;
  category: string;
  accent: AccentColor;
}

const TOPIC_RULES: readonly TopicRule[] = [
  { pattern: /artemis|orion|spacex|телескоп|лун[аы]|затмени|космос|спутник|орбит/i, icon: '🚀', category: 'Космос', accent: 'sky' },
  { pattern: /землетряс|магнитуд/i, icon: '🌋', category: 'Стихия', accent: 'peach' },
  { pattern: /наводн|циклон|шторм|торнадо|ополз|паром|арки холеи/i, icon: '🌊', category: 'Стихия', accent: 'sky' },
  { pattern: /жара|температур/i, icon: '☀️', category: 'Климат', accent: 'peach' },
  { pattern: /пожар|взрыв|шахт|пиротех|электростанц/i, icon: '🔥', category: 'ЧП', accent: 'rose' },
  { pattern: /удар|дрон|ракет|военн|конфликт|блокад|корвет|мост|эскалац|авиаудар|операци.*в венесуэле/i, icon: '⚔️', category: 'Конфликт', accent: 'rose' },
  { pattern: /перемир|прекращ.*огн|мирн.*план|нобелев.*мира|сахарова/i, icon: '🕊️', category: 'Дипломатия', accent: 'mint' },
  { pattern: /олимпи/i, icon: '🏅', category: 'Спорт', accent: 'sky' },
  { pattern: /футбол|лиг[аи] чемпион|чм-2026|fifa/i, icon: '⚽', category: 'Спорт', accent: 'mint' },
  { pattern: /теннис|уимблдон|ролан гаррос|уильямс/i, icon: '🎾', category: 'Спорт', accent: 'mint' },
  { pattern: /ф-1|формул|гран-при|антонелли|бейсбол|супербоул/i, icon: '🏎️', category: 'Спорт', accent: 'sky' },
  { pattern: /оскар|каннск|bafta|кино/i, icon: '🎬', category: 'Кино', accent: 'lemon' },
  { pattern: /грэмми|евровиден|рэпер|тупак|музык/i, icon: '🎵', category: 'Музыка', accent: 'lemon' },
  { pattern: /pantone|саграда фамилия|цвет 2027/i, icon: '🎨', category: 'Культура', accent: 'mint' },
  { pattern: /ии-ассист|openai|sora|binance|взлом|хакер|крипто/i, icon: '🤖', category: 'Технологии', accent: 'lavender' },
  { pattern: /fda|препарат|госпитал|операц.*на мозг/i, icon: '🩺', category: 'Наука и мед', accent: 'mint' },
  { pattern: /давос|вэф|еврозон|ipo|нефт|баррел|топлив|kospi|бирж|экономик/i, icon: '💼', category: 'Экономика', accent: 'sky' },
  { pattern: /выбор|парламент|конгресс|премьер|президент|вотум|референдум|послан|госдум|визит/i, icon: '🏛️', category: 'Политика', accent: 'lavender' },
  { pattern: /протест|миграц|суд|приговор|запрет|раскол|файл.*эпштейн|теракт/i, icon: '⚖️', category: 'Общество', accent: 'peach' },
  { pattern: /поезд|автобус|авиакомпан|spirit airlines/i, icon: '🚆', category: 'Транспорт', accent: 'peach' },
];

const CATEGORY_BY_ICON: Record<string, string> = {
  '🚀': 'Космос',
  '🛰️': 'Космос',
  '🔭': 'Космос',
  '🌕': 'Космос',
  '🌑': 'Космос',
  '🪂': 'Космос',
  '🌋': 'Стихия',
  '🌊': 'Стихия',
  '🌀': 'Стихия',
  '❄️': 'Стихия',
  '🪨': 'Стихия',
  '⛰️': 'Стихия',
  '☀️': 'Климат',
  '🔥': 'ЧП',
  '⚡': 'ЧП',
  '🚨': 'ЧП',
  '⛏️': 'ЧП',
  '⚔️': 'Конфликт',
  '💥': 'Конфликт',
  '⚓': 'Конфликт',
  '🚢': 'Конфликт',
  '🛸': 'Конфликт',
  '🕊️': 'Дипломатия',
  '🤝': 'Дипломатия',
  '🏅': 'Спорт',
  '🥇': 'Спорт',
  '⚽': 'Спорт',
  '🏆': 'Спорт',
  '🎾': 'Спорт',
  '🏎️': 'Спорт',
  '⚾': 'Спорт',
  '🏈': 'Спорт',
  '🎬': 'Кино',
  '🌴': 'Кино',
  '🎵': 'Музыка',
  '🎤': 'Музыка',
  '🎙️': 'Музыка',
  '🎨': 'Культура',
  '⛪': 'Культура',
  '🗽': 'История',
  '🤖': 'Технологии',
  '🔐': 'Технологии',
  '🕵️': 'Кибер',
  '🧠': 'Наука и ИИ',
  '💊': 'Медицина',
  '🏥': 'Медицина',
  '💼': 'Экономика',
  '💶': 'Экономика',
  '📈': 'Экономика',
  '🛢️': 'Энергетика',
  '⛽': 'Энергетика',
  '🏛️': 'Политика',
  '🗳️': 'Политика',
  '🇬🇧': 'Политика',
  '🍁': 'Политика',
  '⚖️': 'Общество',
  '🪧': 'Общество',
  '✊': 'Общество',
  '📂': 'Общество',
  '🚭': 'Общество',
  '🚆': 'Транспорт',
  '✈️': 'Транспорт',
  '🚌': 'Транспорт',
};

export function inferGlobeTopic(note: BoardNoteView): GlobeTopicMeta {
  const explicitEmoji = note.moodEmoji?.trim() || note.statusEmoji?.trim() || null;
  const hay = `${note.title ?? ''} ${note.content ?? ''} ${note.tags.join(' ')}`;
  const matched = TOPIC_RULES.find((r) => r.pattern.test(hay));

  const icon = explicitEmoji || matched?.icon || (note.style !== 'MESSAGE' ? NOTE_STYLE_META[note.style]?.icon : null) || '📰';
  const accent: AccentColor =
    note.accentColor !== 'lavender' || !matched ? note.accentColor : matched.accent;
  const tokens = NOTE_ACCENT_TOKENS[accent] ?? NOTE_ACCENT_TOKENS.lavender;
  const category =
    (explicitEmoji && CATEGORY_BY_ICON[explicitEmoji]) ||
    matched?.category ||
    NOTE_STYLE_META[note.style]?.label ||
    'Новость';

  return {
    icon,
    category,
    accent,
    color: tokens.dot,
    accentBg: tokens.bg,
  };
}
