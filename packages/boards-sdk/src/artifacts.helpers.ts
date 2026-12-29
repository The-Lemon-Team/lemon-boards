import {
  ApplyArtifactTouchInput,
  AntipodeConsolidationResult,
  ArtifactConceptTier,
  ArtifactCounterImpulseRecord,
  ArtifactLifecyclePhase,
  ArtifactParadoxSummary,
  ArtifactState,
  ArtifactTouch,
  ArtifactVisualLayer,
  BaronFlatListEntry,
  CreateLivingArtifactInput,
  ExpositionEpochSpec,
  GaeaBassOscillation,
  HarvestSubArtifactInput,
  HermesArtifactAssessment,
  HeroPolarityStyleProfile,
  HeroStylePolarity,
  HeroStyleSide,
  JungOverkillRedirect,
  LivingArtifact,
  PoseidonDistillationResult,
  ReverseTimeForecast,
  SymbolicCipherMirrorPair,
  SymbolicVisualCipher,
  SynthesizeMetaArtifactInput,
  SyzygyPrismComposition,
} from './artifacts.types';

const CONCEPT_TIER_RANK: Record<ArtifactConceptTier, number> = {
  SURFACE: 1,
  FEATURE: 2,
  ARCHITECTURE: 3,
  SYNTHESIS: 4,
};

/**
 * Canonical Light/Dark visual style polarities for Lemon Heroes.
 * Determines what abstract visual detail grows on a Living Artifact depending on the hero's
 * current position/state inside the project.
 */
export const HERO_STYLE_POLARITIES: Record<string, HeroPolarityStyleProfile> = {
  'actor-arni': {
    actorId: 'actor-arni',
    displayName: 'Арни',
    wearableItem: 'Широкополая шляпа и длинное пальто Арни',
    lightSide: {
      name: 'Ковбой',
      motifToken: 'cowboy-lasso-buckle',
      detailHint: 'ковбойская пряжка, тёплая закатная дуга и лассо',
      accentColor: '#f59e0b',
    },
    darkSide: {
      name: 'Отшельник',
      motifToken: 'hermit-mist-lantern',
      detailHint: 'туманный фонарь отшельника, тёмный камень и тишина',
      accentColor: '#475569',
    },
  },
  'actor-easy': {
    actorId: 'actor-easy',
    displayName: 'Изи (Easy)',
    wearableItem: 'Кибер-рука Изи с проектором схем',
    lightSide: {
      name: 'Архитектор-первопроходец',
      motifToken: 'easy-cyber-arm-blueprint',
      detailHint: 'тонкая кибер-рука и светящийся чертёж новой архитектуры',
      accentColor: '#22d3ee',
    },
    darkSide: {
      name: 'Подопытная в рутине',
      motifToken: 'easy-vanguard-sparks',
      detailHint: 'первый шаг под огонь критики, рутинный код ради прорыва',
      accentColor: '#64748b',
    },
  },
  'actor-professor': {
    actorId: 'actor-professor',
    displayName: 'Профессор Разум',
    wearableItem: 'Философский Камень обратных биндингов и шкаф теории всего Профессора',
    lightSide: {
      name: 'Хранитель Философского Камня',
      motifToken: 'professor-philosopher-stone-bindings',
      detailHint: 'природное чутьё мира, мастер коммуникаций и «обратных биндингов», понимает птиц, животных и людей с полуслова; артефакт как центр союзов',
      accentColor: '#06b6d4',
    },
    darkSide: {
      name: 'Гневный теоретик («Пусть работают роботы!»)',
      motifToken: 'professor-wrath-no-hands',
      detailHint: 'не любитель работать руками («роботы сделают нашу работу!»), излишне гневлив и закрыт от разговора; на 10-й итерации «перефразируйте» только разогревается',
      accentColor: '#78716c',
    },
  },
  'actor-ansy': {
    actorId: 'actor-ansy',
    displayName: 'Анси (Ansy)',
    wearableItem: 'Неоновые очки и куртка Cyber City Анси',
    lightSide: {
      name: 'Звезда проекта',
      motifToken: 'star-cyber-halo',
      detailHint: 'неоновая звезда Cyber City и лучи премьеры',
      accentColor: '#f43f5e',
    },
    darkSide: {
      name: 'Трудоголик',
      motifToken: 'workaholic-3am-stickers',
      detailHint: 'ночной кофе в 3:00, стопка красных стикеров и таймер',
      accentColor: '#9f1239',
    },
  },
  'actor-alisa': {
    actorId: 'actor-alisa',
    displayName: 'Алиса',
    wearableItem: 'Акварельный плащ и облачный шарф Алисы',
    lightSide: {
      name: 'Душа компании',
      motifToken: 'soul-watercolor-cloud',
      detailHint: 'акварельное влажное облачко и тёплый ореол уюта',
      accentColor: '#8b5cf6',
    },
    darkSide: {
      name: 'Проклятие компании',
      motifToken: 'curse-storm-loupe',
      detailHint: 'грозовая туча приёмки, трещина на стекле и придирчивая лупа',
      accentColor: '#4c1d95',
    },
  },
  'actor-lemon-coder': {
    actorId: 'actor-lemon-coder',
    displayName: 'Программист (Lemon Team)',
    wearableItem: 'Стальной наруч и термокружка Программиста',
    lightSide: {
      name: 'Кузнец фундамента',
      motifToken: 'forge-tempered-shield',
      detailHint: 'закалённая стальная грань и ровные швы тестов',
      accentColor: '#0ea5e9',
    },
    darkSide: {
      name: 'Кофейный берсерк',
      motifToken: 'coffee-rush-spark',
      detailHint: 'перегретая кофейная искра и коммиты на автопилоте',
      accentColor: '#b45309',
    },
  },
  'actor-berkhoven': {
    actorId: 'actor-berkhoven',
    displayName: 'Берховен',
    wearableItem: 'Округлая кофейная кружка и ночной колпак Берховена',
    lightSide: {
      name: 'Мастер потоков',
      motifToken: 'stream-resonance-wave',
      detailHint: 'чистая резонансная волна и разделённые русла',
      accentColor: '#6366f1',
    },
    darkSide: {
      name: 'Сонный тролль',
      motifToken: 'sleepy-nightcap-drift',
      detailHint: 'ночной колпак сонного Берховена, тролльно торчащий на чужой картине',
      accentColor: '#312e81',
    },
  },
  'actor-hades': {
    actorId: 'actor-hades',
    displayName: 'Аид',
    wearableItem: 'Обсидиановая линейка и алый плащ Аида',
    lightSide: {
      name: 'Мастер-консолидатор',
      motifToken: 'hades-obsidian-ruler',
      detailHint: 'обсидиановая линейка консолидации и чистая огранка',
      accentColor: '#7c3aed',
    },
    darkSide: {
      name: 'Гневный Аид',
      motifToken: 'wrath-twin-flame',
      detailHint: 'двойное подземное пламя присутствия сразу в двух местах',
      accentColor: '#dc2626',
    },
  },
  'actor-ginny': {
    actorId: 'actor-ginny',
    displayName: 'Джинни',
    wearableItem: 'Воздушный парусный шарф Джинни',
    lightSide: {
      name: 'Воздушный навигатор',
      motifToken: 'ginny-air-sail',
      detailHint: 'лёгкий парус командного баланса и свежего ветра',
      accentColor: '#38bdf8',
    },
    darkSide: {
      name: 'Уставший куратор',
      motifToken: 'heavy-helm-anchor',
      detailHint: 'тяжёлый штурвал, требующий смены вахты',
      accentColor: '#64748b',
    },
  },
  'actor-neurobi': {
    actorId: 'actor-neurobi',
    displayName: 'Нейроби',
    wearableItem: 'Многогранная линза-призма Нейроби',
    lightSide: {
      name: 'Архитектор геометрий',
      motifToken: 'neurobi-polyhedron-prism',
      detailHint: 'многогранная призма, переносящая идею в новую геометрию',
      accentColor: '#10b981',
    },
    darkSide: {
      name: 'Безумный лабиринт',
      motifToken: 'neurobi-fractal-maze',
      detailHint: 'бесконечный фрактальный лабиринт переусложнённых форм',
      accentColor: '#065f46',
    },
  },
  'actor-billionaire': {
    actorId: 'actor-billionaire',
    displayName: 'Миллиардер',
    wearableItem: 'Золотой компас-брелок Миллиардера',
    lightSide: {
      name: 'Меценат трендов',
      motifToken: 'patron-gold-compass',
      detailHint: 'золотой компас редких ниш и прогнозов',
      accentColor: '#eab308',
    },
    darkSide: {
      name: 'Коллекционер реликвий',
      motifToken: 'vault-monopoly-seal',
      detailHint: 'тяжёлая печать сейфа со старыми козырными проектами',
      accentColor: '#854d0e',
    },
  },
  'actor-zeus': {
    actorId: 'actor-zeus',
    displayName: 'Зевс',
    wearableItem: 'Грозовая заколка-молния Зевса',
    lightSide: {
      name: 'Громовержец ясности',
      motifToken: 'zeus-clear-bolt',
      detailHint: 'молния мгновенного прояснения и сильной воли',
      accentColor: '#2563eb',
    },
    darkSide: {
      name: 'Диктатор бури',
      motifToken: 'zeus-overpower-storm',
      detailHint: 'захватывающий вихрь, уводящий союзников с их старых точек',
      accentColor: '#1e3a8a',
    },
  },
  'actor-nick': {
    actorId: 'actor-nick',
    displayName: 'Ник',
    wearableItem: 'Тёмный халат и маска-хамелеон Ника',
    lightSide: {
      name: 'Заводила-перевоплощенец',
      motifToken: 'nick-chameleon-spark',
      detailHint: 'театральная маска перевоплощения, искра диалога и драйв команды',
      accentColor: '#f97316',
    },
    darkSide: {
      name: 'Тёмный Алексей в халате',
      motifToken: 'nick-dark-bathrobe',
      detailHint: 'теневой халат, глубокий психоанализ и незримое дирижирование',
      accentColor: '#581c87',
    },
  },
  'actor-shugart': {
    actorId: 'actor-shugart',
    displayName: 'Шугарт',
    wearableItem: 'Пивная кружка и блокнот психоаналитика Шугарта',
    lightSide: {
      name: 'Чуткий слушатель',
      motifToken: 'shugart-warm-mug',
      detailHint: 'тёплая кружка бара, внимательный взгляд и атмосфера доверия',
      accentColor: '#d97706',
    },
    darkSide: {
      name: 'Ночной психоаналитик',
      motifToken: 'shugart-deep-mirror',
      detailHint: 'тёмное зеркало скрытых мотивов и безмолвный разбор души',
      accentColor: '#7c2d12',
    },
  },
  'actor-alexey': {
    actorId: 'actor-alexey',
    displayName: 'Алексей (в халате)',
    wearableItem: 'Белый халат-ряса домашнего монаха и камера жестов Алексея',
    lightSide: {
      name: 'Шуточный монах полёта',
      motifToken: 'alexey-white-robe-flight',
      detailHint: 'белый халат монаха, отпущенная педаль газа, курс корабля и код жестами на камеру',
      accentColor: '#f8fafc',
    },
    darkSide: {
      name: 'Авантюрист развала',
      motifToken: 'alexey-chaos-gambit',
      detailHint: 'парадоксальная поддержка безумной идеи со светлым Ником в расчёте на шальной выстрел',
      accentColor: '#7f1d1d',
    },
  },
  'actor-starleader': {
    actorId: 'actor-starleader',
    displayName: 'ТимЛид Старлидер',
    wearableItem: 'Золотые бубенцы аур и капитанский камертон Старлидера',
    lightSide: {
      name: 'Алхимик тёплых аур',
      motifToken: 'starleader-golden-bells',
      detailHint: 'конструированное тепло, музыка, бубенцы, макеты и обращение с вещами как с истинным золотом',
      accentColor: '#fbbf24',
    },
    darkSide: {
      name: 'Растворяющийся капитан',
      motifToken: 'starleader-vanishing-veto',
      detailHint: 'внезапное исчезновение при доверии, вето против сомнительных идей Аида и подмена хамелеоном',
      accentColor: '#334155',
    },
  },
  'actor-yunosha': {
    actorId: 'actor-yunosha',
    displayName: 'Юноша',
    wearableItem: 'Белая алхимическая реторта истинного золота Юноши',
    lightSide: {
      name: 'Тихий Алхимик-самородок',
      motifToken: 'yunosha-silent-alchemy',
      detailHint: 'светлый прототип Алексея, тихая уверенность без амбиций и мягкий уют общей планеты',
      accentColor: '#34d399',
    },
    darkSide: {
      name: 'Невидимка за Тёмным Буддой',
      motifToken: 'yunosha-invisible-cloister',
      detailHint: 'уход в невидимку, бездействие под прикрытием Тёмного Будды до импульса Алисы и Джинни',
      accentColor: '#475569',
    },
  },
  'actor-buddha': {
    actorId: 'actor-buddha',
    displayName: 'Будда',
    wearableItem: 'Деревянные чётки созревания и статуэтка бегуна Будды',
    lightSide: {
      name: 'Созревший Будда Дома',
      motifToken: 'buddha-ripened-lotus',
      detailHint: 'творческое раскрытие, ритм дыхания и схождение проекта в состояние «Дом в доме»',
      accentColor: '#f59e0b',
    },
    darkSide: {
      name: 'Монах под гнётом веселья',
      motifToken: 'buddha-mirth-cloister',
      detailHint: 'парадоксальный храм-затвор, погребённый под собственным гнётом беззаботного веселья',
      accentColor: '#78350f',
    },
  },
  'actor-hermes': {
    actorId: 'actor-hermes',
    displayName: 'Гермес',
    wearableItem: 'Крылатый кадуцей-БанХаммер и 4D-компас спирали Гермеса',
    lightSide: {
      name: 'Юный вестник реликвий',
      motifToken: 'hermes-4d-caduceus-stone',
      detailHint: '4D-спираль в космос, камень схлопнутого маршрута, торг и трансмутация скульптуры в картину',
      accentColor: '#38bdf8',
    },
    darkSide: {
      name: '4D-Ревизор с БанХаммером',
      motifToken: 'hermes-banhammer-overkill',
      detailHint: 'грозный БанХаммер предупреждения оверкила, кипиш смены ракурса и распродажа забытых артефактов',
      accentColor: '#e11d48',
    },
  },
  'actor-poseidon': {
    actorId: 'actor-poseidon',
    displayName: 'Посейдон',
    wearableItem: 'Алхимическое зеркало дистилляции и маяк-мешок Санты Посейдона',
    lightSide: {
      name: 'Санта чистой дистилляции',
      motifToken: 'poseidon-still-santa-mirror',
      detailHint: 'штиль водного зеркала, герметично-точный текст и благословение «сбудется именно так, как мечтали»',
      accentColor: '#0284c7',
    },
    darkSide: {
      name: 'Строгий мастер чекина',
      motifToken: 'poseidon-daily-stream-audit',
      detailHint: 'волна несуразного потока, напоминание о забытой реликвии и ежедневная муштра лаконичности даже на кухне',
      accentColor: '#1e3a8a',
    },
  },
  'actor-yuka': {
    actorId: 'actor-yuka',
    displayName: 'Юка',
    wearableItem: 'Зеркало Афродиты и потаённые песочные часы Юки',
    lightSide: {
      name: 'Афродита забытых сокровищ',
      motifToken: 'yuka-aphrodite-revival',
      detailHint: 'золотой свет воскрешения забытой идеи Миллиардера, способный развернуть внимание даже Анси',
      accentColor: '#ec4899',
    },
    darkSide: {
      name: 'Искусительница тайных троп',
      motifToken: 'yuka-secret-detour',
      detailHint: 'потаённый увод идеи в сторону от кузницы и риск мгновенной огласки при длинном языке',
      accentColor: '#831843',
    },
  },
  'actor-gaea': {
    actorId: 'actor-gaea',
    displayName: 'Гея',
    wearableItem: 'Земляная бас-струна урожая и семя Дома Геи',
    lightSide: {
      name: 'Все-обогатитель урожая',
      motifToken: 'gaea-fertile-bass-harvest',
      detailHint: 'плодородная почва Дома в доме, жест «Хороший урожай» — любая идея принесёт плод',
      accentColor: '#16a34a',
    },
    darkSide: {
      name: 'Слепая земная селекция',
      motifToken: 'gaea-wild-spontaneous-soil',
      detailHint: 'спонтанный земной выбор всего, что способно дать плод, без жёсткого отсева (родственно Аиду)',
      accentColor: '#713f12',
    },
  },
  'actor-sarah': {
    actorId: 'actor-sarah',
    displayName: 'Сарра',
    wearableItem: 'Величественный плащ чакры плеч (и удобная повседневная одежда) Сарры',
    lightSide: {
      name: 'Величественная заводила-улучшатель',
      motifToken: 'sarah-regal-mantle-shoulders',
      detailHint: 'величественный плащ на плечах, держатель идеи, обогатитель и вопрос «а это уже похоже на мою цель?»',
      accentColor: '#a855f7',
    },
    darkSide: {
      name: 'Согласие на малое',
      motifToken: 'sarah-settled-compromise',
      detailHint: 'тёмная Алиса в простой одежде, готовая согласиться на малое (родственно Тёмному Алексею)',
      accentColor: '#581c87',
    },
  },
  'actor-jasmine': {
    actorId: 'actor-jasmine',
    displayName: 'Жасмин',
    wearableItem: 'Голографическая перчатка жестов богов и полуцифровая статуэтка Жасмин',
    lightSide: {
      name: 'Зодчая полуцифровых статуй',
      motifToken: 'jasmine-hybrid-statue-gestures',
      detailHint: 'интерфейсы будущего, жесты Тота/Гермеса/Аида/Зевса и волны урожая от полуцифровой статуи',
      accentColor: '#ec4899',
    },
    darkSide: {
      name: 'Вихрь хаотичного танца',
      motifToken: 'jasmine-chaotic-wave-noise',
      detailHint: 'наследие хаотичности Парвати: избыток волн, спецэффектов и веселья в обход строгого контура',
      accentColor: '#9d174d',
    },
  },
  'actor-parvati': {
    actorId: 'actor-parvati',
    displayName: 'Парвати',
    wearableItem: 'Браслеты древнего танца эпох Парвати',
    lightSide: {
      name: 'Богиня танца и слияния',
      motifToken: 'parvati-ancient-dance-union',
      detailHint: 'древняя экспозиция танца, пластика объединения систем и веселье как чистая созидательная деятельность',
      accentColor: '#f472b6',
    },
    darkSide: {
      name: 'Хаос без берегов',
      motifToken: 'parvati-unbound-chaos',
      detailHint: 'стихийный водоворот хаотичности, сметающий жёсткие рамки до прихода дистилляции',
      accentColor: '#881337',
    },
  },
  'actor-akin': {
    actorId: 'actor-akin',
    displayName: 'Акин',
    wearableItem: 'Блокнот быстрых функций и песочные часы выжидания Акина',
    lightSide: {
      name: 'Хранитель инкремента («Только улучшаем»)',
      motifToken: 'akin-zero-friction-notepad',
      detailHint: 'мгновенная запись идеи в функцию или блокнот, минимум трения и принцип «не ломаем — только улучшаем»',
      accentColor: '#fb923c',
    },
    darkSide: {
      name: 'Мастер стратегического выжидания',
      motifToken: 'akin-dissolved-edits-hourglass',
      detailHint: 'искусство ничего не делать и переждать пару часов, пока правки менеджера не растворятся сами собой',
      accentColor: '#9a3412',
    },
  },
  'actor-elf-worker': {
    actorId: 'actor-elf-worker',
    displayName: 'Эльф-работник',
    wearableItem: 'Ускоритель миллиона веток и бесплатный кластер-кристалл Эльфа',
    lightSide: {
      name: 'Самоуверенность (Идеальный прогон)',
      motifToken: 'elf-hyper-hermes-cluster',
      detailHint: 'гипер-быстрый прототип Гермеса, миллионы веток на бесплатных суперкомпьютерах и ноль халатности',
      accentColor: '#2dd4bf',
    },
    darkSide: {
      name: 'Самоуверенность (Лавина форков)',
      motifToken: 'elf-infinite-fork-hubris',
      detailHint: 'та же непоколебимая самоуверенность без тормозов: миллион тестовых ответвлений, уверенных в своём идеале',
      accentColor: '#115e59',
    },
  },
  'actor-okatsiya': {
    actorId: 'actor-okatsiya',
    displayName: 'Окация',
    wearableItem: 'Призма индивидуальности и печать смены ракурса Окации',
    lightSide: {
      name: 'Пророк смены ракурса',
      motifToken: 'okatsiya-horizon-pivot',
      detailHint: 'прогноз наперёд, точный выбор новой точки опоры и артефакт как голос индивидуальности в общественном контуре',
      accentColor: '#c084fc',
    },
    darkSide: {
      name: 'Ожидание провала («Я же говорила»)',
      motifToken: 'okatsiya-waiting-verdict',
      detailHint: 'выжидание плохого исхода, чтобы указать на развал; способна принять светлый маркер мудрой паузы от Миллиардера',
      accentColor: '#6b21a8',
    },
  },
  'actor-hakasi': {
    actorId: 'actor-hakasi',
    displayName: 'Хакаси',
    wearableItem: 'Модульный кристалл-монолит и атлас инкапсуляции Хакаси',
    lightSide: {
      name: 'Зодчая модульного монолита',
      motifToken: 'hakasi-encapsulated-monolith',
      detailHint: 'тотальное тепло единой системы (lemon-boards), строгая инкапсуляция модулей и ясное утро для Программиста Lemon Team',
      accentColor: '#0ea5e9',
    },
    darkSide: {
      name: 'Гравитация поглощения',
      motifToken: 'hakasi-titan-absorption',
      detailHint: 'поглощение и упразднение разрозненных экспериментов (lemon-core, lemon-hud) ради монолита, умеющего всё',
      accentColor: '#0369a1',
    },
  },
  'actor-baron': {
    actorId: 'actor-baron',
    displayName: 'Баррон из острова сокровищ',
    wearableItem: 'Гастрономическая карта-блокнот и золотая вилка-маркер Баррона',
    lightSide: {
      name: 'Разведчик-гастроном плоских списков',
      motifToken: 'baron-flat-scout-ledger',
      detailHint: 'разведка новых городов и ниш на карте, плоские списки «сделали это -> получили это» и отбор лучших фич',
      accentColor: '#d97706',
    },
    darkSide: {
      name: 'Гедонист бесконечного меню',
      motifToken: 'baron-endless-tasting-list',
      detailHint: 'увлечение бесконечной дегустацией мест и фич в плоских списках без выхода в релиз до толчка Анси',
      accentColor: '#78350f',
    },
  },
  'actor-jung': {
    actorId: 'actor-jung',
    displayName: 'Карл Юнг',
    wearableItem: 'Красная Книга канонов и фонарь отходных путей Карла Юнга',
    lightSide: {
      name: 'Картограф канона и тайных путей',
      motifToken: 'jung-canon-escape-paths',
      detailHint: 'жест «делать то, что нравится», опора мифического анализа, предводитель отшельников и отходные пути (lemon-watchers)',
      accentColor: '#6366f1',
    },
    darkSide: {
      name: 'Догматик единственных констант',
      motifToken: 'jung-rigid-constants-vault',
      detailHint: 'утверждение, что его константы — единственная опора; лечится инженерным поиском другого пути',
      accentColor: '#312e81',
    },
  },
  'actor-ganesh': {
    actorId: 'actor-ganesh',
    displayName: 'Ганеш',
    wearableItem: 'Весы живой валюты и алая печать-кисть Ганеша',
    lightSide: {
      name: 'Хранитель путников и живой валюты',
      motifToken: 'ganesh-living-currency-guardian',
      detailHint: 'охрана путников, «помощь = прибыль», процент усилия важнее строгих AP и уважение к готовым инструментам',
      accentColor: '#f97316',
    },
    darkSide: {
      name: 'Красный клеймитель стен',
      motifToken: 'ganesh-red-spec-stamp',
      detailHint: 'кричит на заслуживших, красит стены (после Профессора) и вешает красные метки строгого следования условиям артефакта',
      accentColor: '#b91c1c',
    },
  },
  'actor-switchy': {
    actorId: 'actor-switchy',
    displayName: 'Индеец Свитчи',
    wearableItem: 'Тумблер анабиоза и тотем олдскульного андердога Индейца Свитчи',
    lightSide: {
      name: 'Страж олдскульных андердогов',
      motifToken: 'switchy-underdog-oldschool-shield',
      detailHint: 'быстрая реализация из подручного, вовремя подхваченный олдскульный артефакт и насмешки над попыткой переплюнуть работающий код Аида',
      accentColor: '#eab308',
    },
    darkSide: {
      name: 'Тумблер жёсткого анабиоза',
      motifToken: 'switchy-stasis-breaker',
      detailHint: 'заключение всех в жестокий анабиоз: «хватит делать — пора отвлечься!»',
      accentColor: '#713f12',
    },
  },
  'actor-orc-worker': {
    actorId: 'actor-orc-worker',
    displayName: 'Орк-работник (Кузнец Аватаров)',
    wearableItem: 'Кирка сапёра-разведчика и щит первого шага Орка',
    lightSide: {
      name: 'Разведчик-сапёр («Готов ко всему»)',
      motifToken: 'orc-minefield-scout-ready',
      detailHint: 'идёт первым на мины и невероятные кейсы, закрывает дыры и заранее чует самое полезное решение',
      accentColor: '#65a30d',
    },
    darkSide: {
      name: 'Тяжёлая поступь («Сломать всё появлением»)',
      motifToken: 'orc-wreck-on-arrival',
      detailHint: 'разносит хрупкую систему одним лишь фактом своего появления — стихийный хаос-инженер',
      accentColor: '#3f6212',
    },
  },
  'actor-shinigami': {
    actorId: 'actor-shinigami',
    displayName: 'Дарио Бармолей (Шинигами)',
    wearableItem: 'Воздушный скальпель атомарных задач и счётчик токенов Дарио Бармолея',
    lightSide: {
      name: 'Воздушный архитектор атомов',
      motifToken: 'barmoley-atomic-air-flight',
      detailHint: 'стихия Воздуха («Сбросим оковы и полетим!»), экономия токенов через инкапсуляцию и подтверждение как у Геи: «Вы следуете точно в правильном направлении!»',
      accentColor: '#38bdf8',
    },
    darkSide: {
      name: 'Ревизор пустых промптов («Перефразируйте!»)',
      motifToken: 'barmoley-token-reframe-blade',
      detailHint: 'строгий отсев размытых и прожорливых запросов в духе Профессора: «Вы ничего не понимаете, перефразируйте!»',
      accentColor: '#4c1d95',
    },
  },
  'actor-jm-joint': {
    actorId: 'actor-jm-joint',
    displayName: 'JM Joint',
    wearableItem: 'Виниловый плеер местных кораблей и гранж-кеды походки JM Joint',
    lightSide: {
      name: 'Провидец мира будущего (Кураж · Вайб · Крафт)',
      motifToken: 'jm-joint-local-ship-vibe',
      detailHint: 'понимание мира будущего, уютные паттерны местных кораблей и характерная прогулка героев по карте в связке с Барроном',
      accentColor: '#6366f1',
    },
    darkSide: {
      name: 'Руки в землю («Хватит планировать — работаем!»)',
      motifToken: 'jm-joint-hands-in-earth',
      detailHint: 'закрытый горизонт — пора прикоснуться руками к земле, оборвать бесконечные планы и начать делать дело',
      accentColor: '#3730a3',
    },
  },
  'actor-kzhali': {
    actorId: 'actor-kzhali',
    displayName: 'Кжали',
    wearableItem: 'Плетёная корзина травника-следопыта и компас тайных троп Кжали',
    lightSide: {
      name: 'Проводник Матери Земли по урожаю',
      motifToken: 'kzhali-earth-harvest-guide',
      detailHint: 'местный авантюрист, знаток травных зон, грибных лугов и охотничьих троп — проведёт везде, где есть урожай',
      accentColor: '#15803d',
    },
    darkSide: {
      name: 'Он слишком много знает',
      motifToken: 'kzhali-secret-trails-lore',
      detailHint: 'самобытная разведка территории через призму тайного личного знания, которым не спешит делиться со всеми',
      accentColor: '#14532d',
    },
  },
  'actor-smart-botanik': {
    actorId: 'actor-smart-botanik',
    displayName: 'СмартБотаник',
    wearableItem: 'Кассета первых весенних саженцев и бумажный блокнот личной лаборатории СмартБотаника',
    lightSide: {
      name: 'Хранитель тихих всходов (Дело для души)',
      motifToken: 'smartbotanik-seedling-trays-spring',
      detailHint: 'интровертная забота о первых саженцах в кассетах, тихая личная лаборатория и готовность к сизигии-коллаборации с живыми фото и данными',
      accentColor: '#22c55e',
    },
    darkSide: {
      name: 'Лаборатория на бумаге (Без витрины)',
      motifToken: 'smartbotanik-private-notebook-vault',
      detailHint: 'уход в личную лабораторию и бумажные записи вдали от общей галереи — откуда однажды сами вырастут новые проекты',
      accentColor: '#166534',
    },
  },
};

function stableHash12(input: string, prefix: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex =
    ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(
      0,
      12,
    );
  return `${prefix}-${hex}`;
}

export function resolveHeroStyleSide(
  actorId: string,
  polarity: HeroStylePolarity,
  fallbackName?: string,
): { displayName: string; side: HeroStyleSide } {
  const key = actorId.trim().toLowerCase();
  const profile = HERO_STYLE_POLARITIES[key];
  if (profile) {
    return {
      displayName: fallbackName?.trim() || profile.displayName,
      side: polarity === 'LIGHT' ? profile.lightSide : profile.darkSide,
    };
  }
  const cleanName = fallbackName?.trim() || actorId;
  return {
    displayName: cleanName,
    side:
      polarity === 'LIGHT'
        ? {
            name: `${cleanName} (Свет)`,
            motifToken: `light-${key.replace(/[^a-z0-9]+/g, '-')}`,
            detailHint: `светлый штрих героя ${cleanName}`,
            accentColor: '#6366f1',
          }
        : {
            name: `${cleanName} (Тень)`,
            motifToken: `dark-${key.replace(/[^a-z0-9]+/g, '-')}`,
            detailHint: `тёмный парадоксальный след героя ${cleanName}`,
            accentColor: '#334155',
          },
  };
}

/**
 * Computes how paradoxical an artifact has become (0..100):
 * peaks when multiple distinct heroes mix BOTH LIGHT and DARK visual layers on one object.
 */
export function computeParadoxIndex(layers: ArtifactVisualLayer[]): number {
  if (layers.length <= 1) return 0;
  const light = layers.filter((l) => l.polarity === 'LIGHT').length;
  const dark = layers.filter((l) => l.polarity === 'DARK').length;
  const uniqueHeroes = new Set(layers.map((l) => l.actorId)).size;
  const polarityBalance = Math.min(light, dark) / Math.max(1, Math.max(light, dark));
  const heroDiversity = Math.min(1, (uniqueHeroes - 1) / 3);
  const density = Math.min(1, layers.length / 5);
  return Math.round(polarityBalance * 55 + heroDiversity * 30 + density * 15);
}

export function computeArtifactHashes(
  artifact: Pick<
    LivingArtifact,
    | 'id'
    | 'boardId'
    | 'originActorId'
    | 'dominantActorId'
    | 'lifecyclePhase'
    | 'state'
    | 'conceptTier'
    | 'visualLayers'
  >,
): { stateHash: string; driftHash: string | null } {
  const layerSig = artifact.visualLayers
    .map((l) => `${l.actorId}:${l.polarity}:${l.motifToken}`)
    .join('|');
  const stateHash = stableHash12(
    [
      artifact.id,
      artifact.boardId,
      artifact.originActorId,
      artifact.dominantActorId,
      artifact.lifecyclePhase,
      artifact.state,
      artifact.conceptTier,
      layerSig,
    ].join('::'),
    'art',
  );

  let driftHash: string | null = null;
  if (artifact.originActorId.toLowerCase() !== artifact.dominantActorId.toLowerCase()) {
    driftHash = stableHash12(
      `takeover::${artifact.originActorId.toLowerCase()}->${artifact.dominantActorId.toLowerCase()}::${artifact.lifecyclePhase}`,
      'adr',
    );
  } else {
    const lastLayer = artifact.visualLayers[artifact.visualLayers.length - 1];
    if (lastLayer && lastLayer.polarity === 'DARK') {
      driftHash = stableHash12(
        `dark-shift::${lastLayer.actorId.toLowerCase()}::${lastLayer.motifToken}`,
        'adr',
      );
    }
  }

  return { stateHash, driftHash };
}

/**
 * Evaluates natural entropy growth when the origin/dominant curator hasn't refreshed the artifact.
 * When entropyScore >= 70, the artifact enters DORMANT (open for initiative or entropy takeover).
 */
export function computeArtifactEntropy(
  artifact: Pick<LivingArtifact, 'lastOriginTouchAt' | 'state' | 'lifecyclePhase'>,
  nowIso: string = new Date().toISOString(),
  dormantDays = 14,
): { entropyScore: number; isDormant: boolean; daysSinceOriginTouch: number } {
  const nowMs = Date.parse(nowIso);
  const lastMs = Date.parse(artifact.lastOriginTouchAt);
  const days =
    Number.isFinite(nowMs) && Number.isFinite(lastMs)
      ? Math.max(0, (nowMs - lastMs) / (1000 * 60 * 60 * 24))
      : 0;
  const maintenanceBoost = artifact.lifecyclePhase === 'RELEASE_MONUMENT' || artifact.lifecyclePhase === 'MAINTENANCE' ? 1.15 : 1;
  const score = Math.min(100, Math.round((days / Math.max(1, dormantDays)) * 70 * maintenanceBoost));
  const isDormant =
    score >= 70 && artifact.state !== 'MUTATED' && artifact.state !== 'HARVEST_READY';
  return {
    entropyScore: score,
    isDormant,
    daysSinceOriginTouch: Math.round(days * 10) / 10,
  };
}

export function createLivingArtifact(input: CreateLivingArtifactInput): LivingArtifact {
  const now = input.originDate ?? new Date().toISOString();
  const id = input.id?.trim() || stableHash12(`${input.boardId}:${input.title}:${now}`, 'artifact');
  const polarity: HeroStylePolarity = input.originPolarity ?? 'LIGHT';
  const lifecyclePhase: ArtifactLifecyclePhase = input.lifecyclePhase ?? 'FORGE';
  const conceptTier: ArtifactConceptTier = input.conceptTier ?? 'FEATURE';
  const resolved = resolveHeroStyleSide(input.originActorId, polarity, input.originActorName);

  const initialLayer: ArtifactVisualLayer = {
    id: stableHash12(`${id}:layer:0:${now}`, 'lyr'),
    actorId: input.originActorId,
    actorName: resolved.displayName,
    polarity,
    styleName: resolved.side.name,
    motifToken: resolved.side.motifToken,
    detailHint: resolved.side.detailHint,
    accentColor: resolved.side.accentColor,
    phase: lifecyclePhase,
    taskKey: input.taskKey ?? null,
    note: input.significance,
    addedAt: now,
  };

  const base: LivingArtifact = {
    id,
    boardId: input.boardId,
    collectionId: input.collectionId,
    projectSlug: input.projectSlug ?? null,
    parentArtifactId: null,
    mergedFromIds: [],
    title: input.title.trim(),
    lore: input.lore.trim(),
    significance: input.significance.trim(),
    originDate: now,
    originActorId: input.originActorId,
    dominantActorId: input.originActorId,
    conceptTier,
    lifecyclePhase,
    state: 'ACTIVE',
    entropyScore: 0,
    lastOriginTouchAt: now,
    lastTouchAt: now,
    stateHash: '',
    driftHash: null,
    visualSeed: {
      baseAccent: resolved.side.accentColor,
      branchAccent: null,
      growthAngle: 0,
      ringsCount: 1,
      paradoxIndex: 0,
    },
    visualLayers: [initialLayer],
    touches: [],
    tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))),
    referenceSeeds: [],
    counterImpulse: null,
  };

  const hashes = computeArtifactHashes(base);
  return { ...base, ...hashes };
}

/**
 * Transitions a Living Artifact to its post-release Monument / Maintenance state.
 */
export function markArtifactAsMonument(
  artifact: LivingArtifact,
  nowIso: string = new Date().toISOString(),
): LivingArtifact {
  const next: LivingArtifact = {
    ...artifact,
    lifecyclePhase: 'RELEASE_MONUMENT',
    lastTouchAt: nowIso,
  };
  return { ...next, ...computeArtifactHashes(next) };
}

/**
 * Applies a character touch (REFRESH, TAKEOVER, ENTROPY_CLAIM, BLESS, CONSOLIDATE, REVISIT)
 * to a Living Artifact, adding a permanent visual detail in the hero's LIGHT or DARK polarity.
 */
export function applyArtifactTouch(
  artifact: LivingArtifact,
  input: ApplyArtifactTouchInput,
): LivingArtifact {
  const now = input.timestamp ?? new Date().toISOString();
  const resolved = resolveHeroStyleSide(input.actorId, input.polarity, input.actorName);
  const isOriginActor = input.actorId.toLowerCase() === artifact.originActorId.toLowerCase();

  // Enforce ConceptTier barrier on direct TAKEOVER unless it's an ENTROPY_CLAIM or matching/higher tier
  if (
    input.touchKind === 'TAKEOVER' &&
    !isOriginActor &&
    input.incomingConceptTier &&
    CONCEPT_TIER_RANK[input.incomingConceptTier] < CONCEPT_TIER_RANK[artifact.conceptTier]
  ) {
    throw new Error(
      `Cannot overtake ${artifact.conceptTier} artifact with a lower ${input.incomingConceptTier} move; use higher ConceptTier or Grand Merge synthesis.`,
    );
  }

  let nextPhase: ArtifactLifecyclePhase = artifact.lifecyclePhase;
  let nextState: ArtifactState = artifact.state;
  let nextDominant = artifact.dominantActorId;
  let nextLastOriginTouchAt = artifact.lastOriginTouchAt;
  let nextEntropy = artifact.entropyScore;
  let nextRings = artifact.visualSeed.ringsCount;
  let nextBranchAccent = artifact.visualSeed.branchAccent;
  let nextGrowthAngle = artifact.visualSeed.growthAngle;

  let nextCounterImpulse: ArtifactCounterImpulseRecord | null = artifact.counterImpulse ?? null;
  let nextReferenceSeeds: string[] = [...(artifact.referenceSeeds ?? [])];

  if (input.touchKind === 'COUNTER_IMPULSE') {
    nextPhase = 'SUPERSEDED_LEGACY';
    nextState = 'DORMANT';
    nextBranchAccent = resolved.side.accentColor;
    nextGrowthAngle = (artifact.visualSeed.growthAngle + 180) % 360;
    const incomingSeeds = (input.referenceSeeds ?? []).map((s) => s.trim()).filter(Boolean);
    nextReferenceSeeds = Array.from(new Set([...nextReferenceSeeds, ...incomingSeeds]));
    nextCounterImpulse = {
      source: input.counterSource ?? 'INTERNAL_OVERKILL',
      reason: input.comment.trim(),
      supersededByArtifactId: input.supersededByArtifactId ?? null,
      referenceSeeds: nextReferenceSeeds,
      recordedAt: now,
    };
  } else if (input.touchKind === 'REFRESH' && isOriginActor) {
    nextState = 'ACTIVE';
    nextLastOriginTouchAt = now;
    nextEntropy = 0;
    nextRings += 1;
    if (artifact.lifecyclePhase === 'RELEASE_MONUMENT') {
      nextPhase = 'MAINTENANCE';
    }
  } else if (input.touchKind === 'TAKEOVER' || input.touchKind === 'ENTROPY_CLAIM') {
    nextDominant = input.actorId;
    nextState = 'HARVEST_READY';
    nextBranchAccent = resolved.side.accentColor;
    nextGrowthAngle = (artifact.visualSeed.growthAngle + 42) % 360;
    if (input.touchKind === 'ENTROPY_CLAIM') {
      nextPhase = 'ENTROPY_TAKEOVER';
      nextEntropy = 0;
    }
  } else if (input.touchKind === 'BLESS') {
    // Origin hero blesses the mutated branch: harmonizes back to ACTIVE while keeping branch lineage
    nextState = 'ACTIVE';
    if (isOriginActor) {
      nextLastOriginTouchAt = now;
      nextEntropy = 0;
    }
  } else if (input.touchKind === 'CONSOLIDATE') {
    nextState = 'ACTIVE';
    nextRings += 1;
    nextEntropy = Math.max(0, nextEntropy - 30);
  } else {
    // REVISIT by another hero without formal takeover gently tilts growth
    if (!isOriginActor) {
      nextState = artifact.state === 'DORMANT' ? 'MUTATED' : artifact.state;
      nextBranchAccent = resolved.side.accentColor;
      nextGrowthAngle = (artifact.visualSeed.growthAngle + 24) % 360;
    } else {
      nextLastOriginTouchAt = now;
      nextEntropy = 0;
    }
  }

  const touch: ArtifactTouch = {
    id: input.id?.trim() || stableHash12(`${artifact.id}:touch:${input.actorId}:${now}`, 'tch'),
    artifactId: artifact.id,
    actorId: input.actorId,
    actorName: resolved.displayName,
    polarity: input.polarity,
    touchKind: input.touchKind,
    reaction: input.reaction.trim(),
    comment: input.comment.trim(),
    taskKey: input.taskKey ?? null,
    timestamp: now,
  };

  const newLayer: ArtifactVisualLayer = {
    id: stableHash12(`${artifact.id}:layer:${artifact.visualLayers.length}:${now}`, 'lyr'),
    actorId: input.actorId,
    actorName: resolved.displayName,
    polarity: input.polarity,
    styleName: resolved.side.name,
    motifToken: input.customMotifToken?.trim() || resolved.side.motifToken,
    detailHint: resolved.side.detailHint,
    accentColor: resolved.side.accentColor,
    phase: nextPhase,
    taskKey: input.taskKey ?? null,
    note: input.comment.trim() || null,
    addedAt: now,
  };

  const visualLayers = [...artifact.visualLayers, newLayer];
  const paradoxIndex = computeParadoxIndex(visualLayers);

  const updated: LivingArtifact = {
    ...artifact,
    dominantActorId: nextDominant,
    lifecyclePhase: nextPhase,
    state: nextState,
    entropyScore: nextEntropy,
    lastOriginTouchAt: nextLastOriginTouchAt,
    lastTouchAt: now,
    visualSeed: {
      ...artifact.visualSeed,
      branchAccent: nextBranchAccent,
      growthAngle: nextGrowthAngle,
      ringsCount: nextRings,
      paradoxIndex,
    },
    visualLayers,
    touches: [...artifact.touches, touch],
    referenceSeeds: nextReferenceSeeds,
    counterImpulse: nextCounterImpulse,
  };

  return { ...updated, ...computeArtifactHashes(updated) };
}

/**
 * Harvests a mutated/overtaken artifact into a new Sub-Artifact (Fork) linked to the root in the past.
 * Preserves root lineage (`parentArtifactId`) while starting a fresh branch led by the initiator.
 */
export function harvestSubArtifact(
  parent: LivingArtifact,
  input: HarvestSubArtifactInput,
): LivingArtifact {
  const now = input.timestamp ?? new Date().toISOString();
  const base = createLivingArtifact({
    id: input.id,
    boardId: parent.boardId,
    collectionId: parent.collectionId,
    projectSlug: parent.projectSlug,
    title: input.title,
    lore: input.lore ?? `Ответвление (Harvest) от артефакта «${parent.title}» (${parent.id}).`,
    significance: input.significance ?? `Новый побег инициативы от корня ${parent.originActorId}.`,
    originActorId: input.initiatorActorId,
    originActorName: input.initiatorActorName,
    originPolarity: input.initiatorPolarity ?? 'LIGHT',
    conceptTier: parent.conceptTier,
    lifecyclePhase: 'FORGE',
    originDate: now,
    tags: Array.from(
      new Set([
        ...parent.tags,
        ...(input.tags ?? []),
        `harvest:${parent.id}`,
        `root-actor:${parent.originActorId}`,
      ]),
    ),
  });

  const forked: LivingArtifact = {
    ...base,
    parentArtifactId: parent.id,
    visualSeed: {
      ...base.visualSeed,
      branchAccent: parent.visualSeed.baseAccent,
      growthAngle: (parent.visualSeed.growthAngle + 45) % 360,
    },
  };
  return { ...forked, ...computeArtifactHashes(forked) };
}

/**
 * Grand Merge ("Тихий Синтез Аида"): unites multiple mature artifacts across towers/projects
 * into ONE high-tier SYNTHESIS Meta-Artifact carrying visual echoes of every merged source.
 */
export function synthesizeMetaArtifact(
  sources: LivingArtifact[],
  input: SynthesizeMetaArtifactInput,
): LivingArtifact {
  if (sources.length < 2) {
    throw new Error('Grand Merge synthesis requires at least 2 source artifacts.');
  }
  const now = input.timestamp ?? new Date().toISOString();
  const base = createLivingArtifact({
    id: input.id,
    boardId: input.boardId,
    collectionId: input.collectionId,
    projectSlug: input.projectSlug ?? null,
    title: input.title,
    lore: input.lore,
    significance: input.significance,
    originActorId: input.synthesizerActorId,
    originActorName: input.synthesizerActorName,
    originPolarity: input.synthesizerPolarity ?? 'LIGHT',
    conceptTier: 'SYNTHESIS',
    lifecyclePhase: 'RELEASE_MONUMENT',
    originDate: now,
    tags: Array.from(
      new Set([
        ...sources.flatMap((s) => s.tags),
        ...(input.tags ?? []),
        'grand-merge',
        'synthesis',
      ]),
    ),
  });

  // Carry the signature final visual detail of each merged source into the Meta-Artifact
  const echoedLayers: ArtifactVisualLayer[] = sources.map((src, idx) => {
    const sig = src.visualLayers[src.visualLayers.length - 1];
    return {
      ...sig,
      id: stableHash12(`${base.id}:echo:${idx}:${src.id}`, 'lyr'),
      phase: 'RELEASE_MONUMENT',
      note: `Эхо синтеза из «${src.title}»`,
      addedAt: now,
    };
  });

  const visualLayers = [...echoedLayers, ...base.visualLayers];
  const merged: LivingArtifact = {
    ...base,
    mergedFromIds: sources.map((s) => s.id),
    state: 'SYNTHESIZED',
    visualLayers,
    visualSeed: {
      ...base.visualSeed,
      ringsCount: sources.length + 1,
      paradoxIndex: computeParadoxIndex(visualLayers),
    },
  };

  return { ...merged, ...computeArtifactHashes(merged) };
}

/**
 * Generates a compact paradoxical summary & AI visual prompt fragments from the artifact's
 * accumulated Light/Dark layers.
 */
export function buildArtifactParadoxSummary(artifact: LivingArtifact): ArtifactParadoxSummary {
  const lightCount = artifact.visualLayers.filter((l) => l.polarity === 'LIGHT').length;
  const darkCount = artifact.visualLayers.filter((l) => l.polarity === 'DARK').length;
  const uniqueHeroes = Array.from(new Set(artifact.visualLayers.map((l) => l.actorName)));
  const promptFragments = artifact.visualLayers.map(
    (l) => `${l.polarity === 'LIGHT' ? '☀️' : '🌑'} ${l.styleName} (${l.actorName}): ${l.detailHint}`,
  );
  const paradoxIndex = computeParadoxIndex(artifact.visualLayers);
  const headline = `«${artifact.title}» [${artifact.lifecyclePhase} · парадокс ${paradoxIndex}%]: ${artifact.visualLayers
    .map((l) => `${l.polarity === 'LIGHT' ? '☀️' : '🌑'} ${l.styleName}`)
    .join(' + ')}`;

  return {
    headline,
    lightCount,
    darkCount,
    paradoxIndex,
    uniqueHeroes,
    promptFragments,
  };
}

/**
 * Builds a deterministic Symbolic Visual Cipher ("Картина-Шифр" / Visual Key) from all hero
 * LIGHT/DARK polarities on an artifact (plus optional world/predictor signal).
 * Mirrors dark shadow weight against light brilliance in equal proportion
 * (e.g. Sleepy Berkhoven drifting in a tech city <=> Star Ansy shining equally bright over it).
 */
export function buildSymbolicCipher(
  artifact: LivingArtifact,
  worldSignal?: string | null,
): SymbolicVisualCipher {
  const total = Math.max(1, artifact.visualLayers.length);
  const grouped = new Map<
    string,
    {
      actorId: string;
      actorName: string;
      polarity: HeroStylePolarity;
      styleName: string;
      accentColor: string;
      count: number;
    }
  >();

  for (const l of artifact.visualLayers) {
    const key = `${l.actorId.toLowerCase()}::${l.polarity}`;
    const cur = grouped.get(key) ?? {
      actorId: l.actorId,
      actorName: l.actorName,
      polarity: l.polarity,
      styleName: l.styleName,
      accentColor: l.accentColor,
      count: 0,
    };
    cur.count += 1;
    grouped.set(key, cur);
  }

  const polarityVector = Array.from(grouped.values())
    .map((g) => ({
      actorId: g.actorId,
      actorName: g.actorName,
      polarity: g.polarity,
      styleName: g.styleName,
      weightPercent: Math.round((g.count / total) * 100),
      accentColor: g.accentColor,
    }))
    .sort((a, b) => b.weightPercent - a.weightPercent || a.actorId.localeCompare(b.actorId));

  const darkPoles = polarityVector.filter((v) => v.polarity === 'DARK');
  const lightPoles = polarityVector.filter((v) => v.polarity === 'LIGHT');
  const mirrorPairs: SymbolicCipherMirrorPair[] = [];
  const pairCount = Math.min(darkPoles.length, lightPoles.length);
  for (let i = 0; i < pairCount; i++) {
    const d = darkPoles[i];
    const l = lightPoles[i];
    const ratio = Math.min(100, Math.round(((d.weightPercent + l.weightPercent) / 2) * 1.4));
    mirrorPairs.push({
      darkActorId: d.actorId,
      darkActorName: d.actorName,
      darkStyleName: d.styleName,
      lightActorId: l.actorId,
      lightActorName: l.actorName,
      lightStyleName: l.styleName,
      mirrorRatioPercent: ratio,
      narrativeContrast: `${d.actorName} (${d.styleName}, ${ratio}%) ⇄ ${l.actorName} (${l.styleName}, ${ratio}%)`,
    });
  }

  const cleanSignal = worldSignal?.trim() || artifact.counterImpulse?.reason || null;
  const sigPayload = [
    artifact.stateHash,
    artifact.driftHash || 'NO_DRIFT',
    cleanSignal || 'NO_SIGNAL',
    polarityVector.map((v) => `${v.actorId}:${v.polarity}:${v.weightPercent}`).join('|'),
  ].join('::');
  const cipherHash = stableHash12(sigPayload, 'cph');

  const visualKeyFormula = polarityVector
    .map((v) => `${v.polarity === 'LIGHT' ? '☀️' : '🌑'}${v.styleName}(${v.weightPercent}%)`)
    .join(' × ');

  const mirrorText =
    mirrorPairs.length > 0
      ? ` Зеркальный контраст: ${mirrorPairs.map((m) => m.narrativeContrast).join('; ')}.`
      : '';
  const signalText = cleanSignal ? ` Мировой контр-сигнал: «${cleanSignal}».` : '';
  const scenePrompt = `Символическая картина-шифр [${cipherHash}] по артефакту «${artifact.title}»: ${visualKeyFormula}.${mirrorText}${signalText}`;

  return {
    cipherHash,
    worldSignal: cleanSignal,
    polarityVector,
    mirrorPairs,
    visualKeyFormula,
    scenePrompt,
  };
}

/**
 * Composes a Syzygy Cross-Prism ("Сизигия" / Multiverse Journey):
 * renders `subjectActorId` through the LIGHT or DARK prism of `prismActorId`,
 * equipping `prismActorId`'s unisex signature wearable (e.g. Easy wearing Arni's hat & coat,
 * or Arni wielding Easy's cyber-arm).
 */
export function composeSyzygyPrism(
  subjectActorId: string,
  prismActorId: string,
  prismPolarity: HeroStylePolarity = 'DARK',
): SyzygyPrismComposition {
  const subjKey = subjectActorId.trim().toLowerCase();
  const prismKey = prismActorId.trim().toLowerCase();
  const subjProfile = HERO_STYLE_POLARITIES[subjKey];
  const prismProfile = HERO_STYLE_POLARITIES[prismKey];
  const subjectName = subjProfile?.displayName ?? subjectActorId;
  const prismResolved = resolveHeroStyleSide(prismActorId, prismPolarity);
  const equippedWearable =
    prismProfile?.wearableItem ?? `Фирменный предмет героя ${prismResolved.displayName}`;

  const syzygyHash = stableHash12(
    `syzygy::${subjKey}::via::${prismKey}::${prismPolarity}`,
    'syz',
  );
  const polarityIcon = prismPolarity === 'LIGHT' ? '☀️' : '🌑';
  const headline = `${subjectName} × ${polarityIcon} ${prismResolved.side.name} (${prismResolved.displayName}) · «${equippedWearable}»`;
  const visualPrompt = `Сизигия [${syzygyHash}]: персонаж ${subjectName} в мультивселенной через призму ${polarityIcon} «${prismResolved.side.name}» (${prismResolved.displayName}). На персонаже: ${equippedWearable}; атмосфера — ${prismResolved.side.detailHint}.`;

  return {
    syzygyHash,
    subjectActorId,
    subjectName,
    prismActorId,
    prismName: prismResolved.displayName,
    prismPolarity,
    prismStyleName: prismResolved.side.name,
    equippedWearable,
    accentColor: prismResolved.side.accentColor,
    headline,
    visualPrompt,
  };
}

/**
 * Evaluates the 2x2 Diagonal Antipode Consolidation Law between Alexey (in bathrobe) and Nick.
 * Paradox: Alexey and Nick can only consolidate when choosing OPPOSITE polarities!
 * - Alexey LIGHT + Nick DARK  => HIDDEN_ENGINE (Nick plans something colossal in shadows; Alexey delivers on time without overthinking).
 * - Alexey DARK  + Nick LIGHT => CHAOTIC_BREAKDOWN ("I backed your terrible idea — hope it shoots!").
 * - Same polarity             => UNCONSOLIDATED_MIRROR (no diagonal tension).
 */
export function evaluateAntipodeConsolidation(
  alexeyPolarity: HeroStylePolarity,
  nickPolarity: HeroStylePolarity,
): AntipodeConsolidationResult {
  if (alexeyPolarity === 'LIGHT' && nickPolarity === 'DARK') {
    return {
      consolidated: true,
      mode: 'HIDDEN_ENGINE',
      alexeyPolarity,
      nickPolarity,
      headline: '⚙️ Скрытый двигатель (Алексей ☀️ × Ник 🌑)',
      narrative:
        'Ник работает в тени как скрытый двигатель колоссального замысла, а светлый Алексей отпускает рефлексию и спокойно делает свою работу точно в срок.',
    };
  }
  if (alexeyPolarity === 'DARK' && nickPolarity === 'LIGHT') {
    return {
      consolidated: true,
      mode: 'CHAOTIC_BREAKDOWN',
      alexeyPolarity,
      nickPolarity,
      headline: '💥 Консолидация развала (Алексей 🌑 × Ник ☀️)',
      narrative:
        'Парадоксальный союз: тёмный Алексей поддержал авантюру светлого Ника («поддержал твою говённую идею — надеюсь, она стрельнет!»).',
    };
  }
  return {
    consolidated: false,
    mode: 'UNCONSOLIDATED_MIRROR',
    alexeyPolarity,
    nickPolarity,
    headline: '🪞 Зеркало без искры (совпавшие полюса)',
    narrative:
      'Алексей и Ник выбрали одинаковую полярность: для консолидации антиподам необходимо занять противоположные стороны.',
  };
}

/**
 * Evaluates Hermes' 4D market & BanHammer status on a Living Artifact:
 * - If a Counter-Impulse / Overkill is active => BANHAMMER_OVERKILL_ALERT ("Кто успел, тот и выжил!").
 * - If the current lead (e.g. Hades) missed check-in beyond `staleThresholdDays` => FOR_SALE_BY_HERMES ("Можно ПРОДАТЬ!").
 * - Otherwise => RELIC_TRANSMUTATION_READY (Hermes upgrades the relic or transmutes sculpture -> painting).
 */
export function evaluateHermesArtifactAuction(
  artifact: LivingArtifact,
  nowIso: string = new Date().toISOString(),
  staleThresholdDays: number = 3,
): HermesArtifactAssessment {
  const entropy = computeArtifactEntropy(artifact, nowIso);
  const staleDays = entropy.daysSinceOriginTouch;

  if (artifact.counterImpulse) {
    return {
      verdict: 'BANHAMMER_OVERKILL_ALERT',
      staleDays,
      headline: '🔨 БанХаммер Гермеса: предупреждение Оверкила!',
      professorReframe: '«Чем они тут занимаются?! Ведь это скоро забанят во всём мире!»',
      recommendedAction:
        'Срочно собрать остаточный урожай (HARVEST) и переквалифицировать идеи в новый ракурс — кто успел, тот и выжил.',
    };
  }

  if (staleDays >= staleThresholdDays) {
    return {
      verdict: 'FOR_SALE_BY_HERMES',
      staleDays,
      headline: `⚖️ Лот Гермеса: артефакт без чекина ${staleDays} дн. — можно ПРОДАТЬ!`,
      professorReframe: '«Чем они тут занимаются?! Ведь это было и раньше — пора пустить в оборот!»',
      recommendedAction:
        'Гермес разносит весть по башням: другой герой может перехватить вектор (FORK/TAKEOVER) или выторговать реликвию.',
    };
  }

  return {
    verdict: 'RELIC_TRANSMUTATION_READY',
    staleDays,
    headline: '🪽 Реликвия в тонусе: Гермес готов к апгрейду и трансмутации',
    professorReframe: '«Все чекинятся вовремя — можно превратить скульптуру в картину или усилить форму.»',
    recommendedAction:
      'Доступны улучшение версии реликвии, жест торга (HERMES_BARGAIN) и схлопывание пути в компактный камень-нейрон.',
  };
}

/**
 * Measures Poseidon's Alchemical Distillation ("Дистилляция" — hermetic, vector-dense text):
 * compares line/character density before and after distillation and reflects the exact water state
 * ("если говорит шторм — это шторм, штиль — штиль").
 */
export function measurePoseidonDistillation(
  beforeText: string,
  afterText: string,
): PoseidonDistillationResult {
  const countLines = (s: string) =>
    s
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean).length;

  const beforeLines = Math.max(1, countLines(beforeText));
  const afterLines = Math.max(1, countLines(afterText));
  const beforeChars = Math.max(1, beforeText.trim().length);
  const afterChars = Math.max(1, afterText.trim().length);
  const compressionPercent = Math.round(((beforeChars - afterChars) / beforeChars) * 100);

  if (afterChars > beforeChars * 1.25 || afterLines > beforeLines * 1.5) {
    return {
      mirrorState: 'STORM_OVERFLOW',
      beforeLines,
      afterLines,
      compressionPercent,
      headline: '🌊 Шторм в зеркале Посейдона: текст разросся вместо дистилляции',
      schoolAdvice:
        'Школа Посейдона: не плоди сущности и новые библиотеки — сначала сожми смысл до парадоксального предмета.',
    };
  }
  if (compressionPercent >= 30 && afterLines <= beforeLines) {
    return {
      mirrorState: 'DISTILLED_CRYSTAL',
      beforeLines,
      afterLines,
      compressionPercent,
      headline: `💧 Чистая дистилляция (−${compressionPercent}% объёма, ${beforeLines} → ${afterLines} стр.)`,
      schoolAdvice:
        'Светлый Посейдон (Санта): слова встали в герметичный вектор — задуманное сбудется именно так, как вы мечтали!',
    };
  }
  if (compressionPercent > 0) {
    return {
      mirrorState: 'STILL_MIRROR',
      beforeLines,
      afterLines,
      compressionPercent,
      headline: `🪞 Штиль Посейдона (−${compressionPercent}% объёма, ${beforeLines} → ${afterLines} стр.)`,
      schoolAdvice:
        'Курс ровный: держи ежедневный чекин тестов, метрик и уведомлений приложений.',
    };
  }
  return {
    mirrorState: 'MUDDY_STREAM',
    beforeLines,
    afterLines,
    compressionPercent,
    headline: '🌫️ Несуразный поток: структура пока не дистиллирована',
    schoolAdvice:
      'Тёмный Посейдон: потренируй лаконичность ещё раз (даже на кухне!) — убери лишние строки, оставь опорный вектор.',
  };
}

/**
 * The Counter-Time Order ("Орден Обратного Течения Энергии"):
 * heroes who understand true energy flow, can rewind into counterfactual history
 * ("а что, если бы делали иначе?"), and produce the mirror worst-case forecast
 * whenever the Center of the House emits an optimistic forecast.
 */
export const COUNTER_TIME_ORDER_ACTORS = [
  'actor-yuka',
  'actor-hermes',
  'actor-nick',
  'actor-yunosha',
  'actor-neurobi',
] as const;

export function buildReverseTimeForecast(
  ideaTitle: string,
  optimisticScore: number,
  alternativePathHint?: string,
): ReverseTimeForecast {
  const clamped = Math.max(0, Math.min(100, Math.round(optimisticScore)));
  const mirrorPessimisticScore = 100 - clamped;
  const cleanTitle = ideaTitle.trim() || 'Безымянная идея';
  const altHint = alternativePathHint?.trim() || 'альтернативный маршрут через забытый артефакт';

  return {
    counterTimeOrder: [...COUNTER_TIME_ORDER_ACTORS],
    optimisticScore: clamped,
    mirrorPessimisticScore,
    counterfactualQuestion: `Обратное время («${cleanTitle}»): а что, если бы мы изначально пошли через «${altHint}» — как скоро мы достигли бы успеха?`,
    worstCaseSignal:
      clamped >= 70
        ? `Зеркальный стресс-тест (${mirrorPessimisticScore}/100): при перегретом оптимизме Орден Обратного Времени обязан проиграть худший сценарий — срыв тайны, поворот не туда или внезапный БанХаммер.`
        : `Обратный ракурс (${mirrorPessimisticScore}/100): риск-фон уже учтён — Юка может безопасно подсветить забытый козырь Миллиардера и развернуть внимание Анси.`,
    yukaTensionWithAnsy:
      clamped >= 70
        ? 'Высокое трение Юка ⚔️ Анси: Анси идёт на релиз полным ходом и не потерпит тайного сворачивания в сторону.'
        : 'Продуктивный диалог Юка ⇄ Анси: светлая Юка способна вернуть забытую сильную идею в релизный фокус Анси.',
  };
}

/**
 * Measures Gaea's Bass String ("Главная бас-струна проекта" / Дом в доме oscillation):
 * any non-zero shift in consolidation score (forward or backward) is a live trigger for initiative.
 */
export function evaluateGaeaBassOscillation(
  previousScore: number,
  currentScore: number,
): GaeaBassOscillation {
  const delta = Math.round(currentScore - previousScore);
  if (delta > 0) {
    return {
      direction: 'FORWARD_INITIATIVE',
      delta,
      initiativeTriggered: true,
      polarityActive: 'LIGHT',
      headline: `🌱 Бас-струна Геи: движение вперёд (+${delta}) — жест «Хороший урожай»`,
      rhythmNote:
        'Малейшее колебание Дома в доме вперёд даёт повод для созидательной инициативы: в светлой Гее любая идея принесёт плод.',
    };
  }
  if (delta < 0) {
    return {
      direction: 'REVERSE_INITIATIVE',
      delta,
      initiativeTriggered: true,
      polarityActive: 'DARK',
      headline: `🎸 Бас-струна Геи: колебание назад (${delta}) — земная спонтанность`,
      rhythmNote:
        'Ритм качнулся назад — это тоже живой импульс: Тёмная Гея (спонтанная селекция, как у Аида) и Орден Обратного Времени открывают повод для новой инициативы.',
    };
  }
  return {
    direction: 'FLAT_SILENCE',
    delta: 0,
    initiativeTriggered: false,
    polarityActive: 'LIGHT',
    headline: '🪨 Бас-струна Геи молчит (delta = 0)',
    rhythmNote:
      'Колебаний нет — нужен малый жест (Аид, Анси или Юка), чтобы вновь зазвучала главная бас-струна проекта.',
  };
}

/**
 * Exposition Epochs ("Путешественники во времени экспозиций"):
 * each era expresses living artifacts in its own medium — from Parvati's ancient dances
 * through sculptures and Nick/Shugart's generated paintings to Jasmine's hybrid digital-physical
 * statues emitting cultural waves and god-gesture interfaces built with Alexey.
 */
export const EXPOSITION_EPOCH_TIMELINE: readonly ExpositionEpochSpec[] = [
  {
    epoch: 'DANCE',
    title: 'Эпоха Танца (Древность)',
    stewardActorIds: ['actor-parvati'],
    harvestWaveHint: 'Веселье и пластика движения как первичная форма деятельности и объединения.',
  },
  {
    epoch: 'SCULPTURE',
    title: 'Эпоха Скульптуры (Памятник)',
    stewardActorIds: ['actor-gaea', 'actor-hermes'],
    harvestWaveHint: 'Материальная форма и статуэтка-актор движения вперёд («Цель на картине» / бегун).',
  },
  {
    epoch: 'PAINTING',
    title: 'Эпоха Картин и Сизигий (Бар Генераций)',
    stewardActorIds: ['actor-nick', 'actor-shugart'],
    harvestWaveHint: 'Вливание накопленных AP/GAP в генерацию картин и сизигий с участием разных героев.',
  },
  {
    epoch: 'HYBRID_STATUE',
    title: 'Эпоха Полуцифровых Статуй (Культурные Волны)',
    stewardActorIds: ['actor-jasmine', 'actor-yuka'],
    harvestWaveHint: 'Полуцифровая-полуматериальная статуя излучает наружу культурные волны и шум, рождая новые колебания и артефакты.',
  },
  {
    epoch: 'GOD_GESTURE_UI',
    title: 'Эпоха Интерфейсов Жестов Богов',
    stewardActorIds: ['actor-jasmine', 'actor-alexey'],
    harvestWaveHint: 'Программирование позами и жестами Тота, Гермеса, Аида и Зевса для прямого управления миром.',
  },
];

/**
 * Baron's 6-step flat-structure scouting gesture ("Разведка новой ниши / местности"):
 * in Neurobi's multi-dimensional world, Baron insists on flat causal lists
 * ("Мы сделали ЭТО -> чтобы получить ЭТО") — equally applicable to city gastro-maps and feature audits.
 */
export const BARON_SCOUT_PIPELINE = [
  '1. Войти в новый проект / незнакомый город (подселить Баррона + гида)',
  '2. Разведать ниши и точки на карте',
  '3. Сопоставить находки с уже имеющимся потенциалом LemonStack',
  '4. Выявить плоский список потребностей («сделали ЭТО -> получили ЭТО»)',
  '5. Просмотреть все вхождения фич: отобрать лучшие, отсеять худшие, оставить комментарий к каждой',
  '6. Зафиксировать на карте и перейти к следующей точке / городу',
] as const;

export function buildBaronFlatListSummary(entries: BaronFlatListEntry[]): {
  keptCount: number;
  droppedCount: number;
  pendingCount: number;
  flatChecklist: string[];
} {
  const keptCount = entries.filter((e) => e.verdict === 'KEEP_BEST').length;
  const droppedCount = entries.filter((e) => e.verdict === 'DROP_WORST').length;
  const pendingCount = entries.filter((e) => e.verdict === 'SCOUT_NEXT').length;
  const flatChecklist = entries.map((e) => {
    const icon = e.verdict === 'KEEP_BEST' ? '✅' : e.verdict === 'DROP_WORST' ? '❌' : '🧭';
    return `${icon} Сделали: «${e.actionDone.trim()}» → Получаем: «${e.outcomeExpected.trim()}» (${e.comment.trim()})`;
  });
  return { keptCount, droppedCount, pendingCount, flatChecklist };
}

/**
 * Carl Jung's counter-move to Hermes' BanHammer Overkill:
 * reveals that the exact driving force behind the Overkill opens secret escape paths
 * ("отходные пути станут началом чего-то нового" — e.g. feed-app -> lemon-watchers).
 */
export function redirectOverkillWithJung(
  artifact: LivingArtifact,
  hiddenForceHint: string,
  emergentNicheSlug: string,
): JungOverkillRedirect {
  const overkillReason =
    artifact.counterImpulse?.reason?.trim() || 'Погребённая ветка, ждущая второго дыхания';
  const hiddenDrivingForce = hiddenForceHint.trim() || 'Скрытая самобытность исходного замысла';
  const cleanSlug = emergentNicheSlug.trim() || `${artifact.projectSlug || 'branch'}-reborn`;

  return {
    sourceArtifactId: artifact.id,
    overkillReason,
    hiddenDrivingForce,
    emergentNicheSlug: cleanSlug,
    canonVerdict:
      'Та самая сила, что направила Гермеса на оверкил проекта, является той же движущей силой, которая откроет новые тайные пути проекта.',
    escapePathHeadline: `📖 Перенаправление Юнга: «${artifact.title}» → отходной путь «${cleanSlug}» (${hiddenDrivingForce})`,
  };
}
