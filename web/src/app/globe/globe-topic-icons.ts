import { AccentColor, BoardNoteView, NOTE_ACCENT_TOKENS } from '@lemon/boards-sdk';
import { NOTE_STYLE_META } from '../core/board-style.utils';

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
  { pattern: /космос|спутник|орбит|ракет|телескоп|лун[аы]|затмени|spacex|nasa/i, icon: '🚀', category: 'Космос', accent: 'sky' },
  { pattern: /землетряс|вулкан|магнитуд/i, icon: '🌋', category: 'Природа', accent: 'peach' },
  { pattern: /море|океан|пляж|наводн|циклон|шторм|остров|круиз/i, icon: '🌊', category: 'Природа', accent: 'sky' },
  { pattern: /гор[аы]|поход|трекинг|альп|кемпинг|лес/i, icon: '⛰️', category: 'Путешествия', accent: 'mint' },
  { pattern: /полет|перел[её]т|авиа|аэропорт|поезд|вокзал|маршрут|путешеств/i, icon: '✈️', category: 'Транспорт', accent: 'peach' },
  { pattern: /кофе|кафе|ресторан|завтрак|ужин|еда|кухн|пицц|суши/i, icon: '🍽️', category: 'Места', accent: 'lemon' },
  { pattern: /музей|галере|выставк|театр|архитектур|памятник|культур/i, icon: '🎨', category: 'Культура', accent: 'mint' },
  { pattern: /кино|фильм|премьер|фестивал|оскар/i, icon: '🎬', category: 'Кино', accent: 'lemon' },
  { pattern: /концерт|музык|альбом|трек|фестивал/i, icon: '🎵', category: 'Музыка', accent: 'lemon' },
  { pattern: /футбол|теннис|олимпи|матч|турнир|спорт|марафон/i, icon: '🏅', category: 'Спорт', accent: 'mint' },
  { pattern: /код|релиз|деплой|сервер|стартап|ии|ai|технолог|разработк/i, icon: '🤖', category: 'Технологии', accent: 'lavender' },
  { pattern: /наук|исследован|медиц|клиник|лаборатор/i, icon: '🩺', category: 'Наука', accent: 'mint' },
  { pattern: /бизнес|экономик|рынок|инвестиц|финанс|конференц|форум/i, icon: '💼', category: 'Экономика', accent: 'sky' },
  { pattern: /пожар|авари|чп|эвакуац/i, icon: '🔥', category: 'Происшествия', accent: 'rose' },
  { pattern: /перемир|дипломат|саммит|переговор/i, icon: '🕊️', category: 'События', accent: 'mint' },
  { pattern: /выбор|парламент|конгресс|президент|правительств/i, icon: '🏛️', category: 'Политика', accent: 'lavender' },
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

  const icon = explicitEmoji || (note.style !== 'MESSAGE' ? NOTE_STYLE_META[note.style]?.icon : null) || matched?.icon || '📍';
  const accent: AccentColor =
    note.accentColor !== 'lavender' || !matched ? note.accentColor : matched.accent;
  const tokens = NOTE_ACCENT_TOKENS[accent] ?? NOTE_ACCENT_TOKENS.lavender;
  const category =
    (explicitEmoji && CATEGORY_BY_ICON[explicitEmoji]) ||
    (note.style !== 'MESSAGE' ? NOTE_STYLE_META[note.style]?.label : null) ||
    matched?.category ||
    'Заметка';

  return {
    icon,
    category,
    accent,
    color: tokens.dot,
    accentBg: tokens.bg,
  };
}
