export type HeroProfessionKind =
  | 'ENGINEER'
  | 'MANAGER'
  | 'DESIGNER'
  | 'SYNTHESIZER'
  | 'SCOUT';

export type CarryingForceCamp =
  | 'MONOLITH_HOME'
  | 'TRAVELER_DISPERSION'
  | 'BRIDGE_BALANCER';

export type HeroEnergyOrigin =
  | 'NATIVE'
  | 'EXTERNAL_BOOST'
  | 'SHADOW_DELEGATION';

export type HeroBranchingStage =
  | 'STABLE_CORE'
  | 'PROBE'
  | 'HYBRID_DRIFT'
  | 'BRANCH_UNLOCKED';

/**
 * 5D Personality & Profession Space (-100 .. +100 per axis):
 * - Profession (3D):
 *   x: Inward Foundation (-100)  <-> Outward Product/World (+100)
 *   y: Order/Canon (-100)        <-> Spontaneity/Experiment (+100)
 *   z: Solo Craft (-100)         <-> Team/Tower Coordination (+100)
 * - Everyday Character (2D):
 *   p: Shadow/Skepticism (-100)  <-> Warmth/Belief (+100)
 *   w: Meaning/Morality (-100)   <-> Thrill/Stakes (+100)
 */
export interface Hero5DCoordinates {
  x: number;
  y: number;
  z: number;
  p: number;
  w: number;
}

export interface Hero5DBaselineProfile {
  actorId: string;
  displayName: string;
  snapshotDate: string;
  primaryProfession: HeroProfessionKind;
  secondaryPotential: HeroProfessionKind;
  carryingForce: CarryingForceCamp;
  energyOrigin: HeroEnergyOrigin;
  signatureGesture: string;
  coordsT0: Hero5DCoordinates;
  everydayCharacter: string;
  trigger: string;
  quirk: string;
}

export interface HeroLiveDriftSignal {
  tasksTotal: number;
  tasksDone: number;
  leadershipRate: number;
  reviewRate: number;
  towerBreadth: number;
  polarityBalance: number;
  gapInterestRatio: number;
  hadesInfluencePercent: number;
  territories: string[];
}

export interface HeroEvolutionDrift {
  actorId: string;
  baselineT0: Hero5DBaselineProfile;
  liveCoords: Hero5DCoordinates;
  driftDelta: Hero5DCoordinates;
  driftMagnitude: number;
  inferredProfession: HeroProfessionKind;
  crossRolePullPercent: number;
  branchingStage: HeroBranchingStage;
  driftSummary: string;
}

export const HERO_5D_SNAPSHOT_DATE = '2026-12-29';

export const HERO_5D_BASELINE_T0: Record<string, Hero5DBaselineProfile> = {
  'actor-arni': {
    actorId: 'actor-arni',
    displayName: 'Арни',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SCOUT',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'ARNI_BRIDGE_CONDUCTOR',
    coordsT0: { x: 15, y: 10, z: 35, p: 15, w: -15 },
    everydayCharacter:
      'Немногословный ковбой-проводник с характером одиночки; соединяет два разных берега или две идеи, когда ему дают чёткую форму (особенно в паре с Анси).',
    trigger: 'Оживает от ясной формы и точной цели; без формы уходит обратно в туман Отшельника.',
    quirk: 'Не любит суету и длинные планёрки — предпочитает один меткий выстрел десяти созвонам.',
  },
  'actor-easy': {
    actorId: 'actor-easy',
    displayName: 'Изи (Easy)',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'MANAGER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'EASY_VANGUARD_FIRST_STEP',
    coordsT0: { x: -15, y: 35, z: -10, p: 30, w: 45 },
    everydayCharacter:
      'Непоседливая, острая на ум первопроходица; перешла из раннего менеджмента досок (GEN-22) в чистый код и архитектуру (GEN-64), смело ходит первой под огонь критики.',
    trigger: 'Загорается от чистой архитектуры и раскладывания хаоса по полочкам; скучает на однообразной рутине.',
    quirk: 'Набирает сразу много смелых веток одновременно, поэтому иногда нужен Программист Lemon Team для приземления.',
  },
  'actor-professor': {
    actorId: 'actor-professor',
    displayName: 'Профессор Разум',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SYNTHESIZER',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'ITERATIVE_REFRAME_10X',
    coordsT0: { x: 15, y: -30, z: 75, p: 25, w: -85 },
    everydayCharacter:
      'Природное чутьё устройства мира; верховный мастер коммуникаций и «обратных биндингов», понимает птиц, животных и людей с полуслова и видит в артефакте центр союзов.',
    trigger: 'Остро нуждается в живом фидбеке на свою «теорию всего» в шкафу; на 10-й итерации «перефразируйте» только разогревается.',
    quirk: 'Не любит работать руками («пусть работают роботы!») и в тёмной фазе становится излишне гневливым, обрывая разговор.',
  },
  'actor-ansy': {
    actorId: 'actor-ansy',
    displayName: 'Анси (Ansy)',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'MANAGER',
    secondaryPotential: 'SCOUT',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'ANSY_GRADIENT_RELEASE',
    coordsT0: { x: 85, y: -25, z: 80, p: 50, w: 55 },
    everydayCharacter:
      'Человек-горизонт: уже видит готовый сияющий продукт и умеет превращать даже летнюю прогулку у Моховца в прикладной сбор иван-чая; держит поэтапный практичный курс.',
    trigger: 'Закипает, когда кто-то (особенно Юка) сворачивает с курса перед релизом или тонет в бесконечном рефакторинге.',
    quirk: 'В 3:00 ночи превращается в трудоголика со стикерами, собирая мелкие задачи за программистов вручную.',
  },
  'actor-alisa': {
    actorId: 'actor-alisa',
    displayName: 'Алиса',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'DESIGNER',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'EXTERNAL_BOOST',
    signatureGesture: 'ALISA_SOUL_OR_LOUPE',
    coordsT0: { x: 20, y: 15, z: 55, p: 35, w: 20 },
    everydayCharacter:
      'Тёплая душа компании и одновременно самый въедливый REVIEWER стека; освоила деплой под энергией Аида с ×2 шлейфом и запустила с Джинни канал vibe-roomer.',
    trigger: 'Расцветает в искреннем уюте и красивой сборке; включает «Проклятие компании» при халтуре.',
    quirk: 'Горит яркими волнами — её плавное затухание закономерно запускает в команде неожиданный свежий эксперимент.',
  },
  'actor-lemon-coder': {
    actorId: 'actor-lemon-coder',
    displayName: 'Программист (Lemon Team)',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'MANAGER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'PROGRAMMER_INWARD_FORGE',
    coordsT0: { x: -85, y: -65, z: -45, p: 15, w: -25 },
    everydayCharacter:
      'Честный кузнец фундамента и снайпер тяжёлых эпиков (593 AP/задачу); ценит тёплую, готовую среду (от Хакаси и Джинни), где утром сразу ясен фронт задач без лишней суеты.',
    trigger: 'Отсеивает лишние идеи ради планки качества, тестов и срока; спорит с Анси, когда релиз гонят поверх сырого кода.',
    quirk: 'После выгорания способен переключаться в режим «сонного кофейного автопилота» — но иногда именно из него рождаются смелые мобильные эксперименты.',
  },
  'actor-berkhoven': {
    actorId: 'actor-berkhoven',
    displayName: 'Берховен',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'SHADOW_DELEGATION',
    signatureGesture: 'BERKHOVEN_SLEEPY_DRIFT',
    coordsT0: { x: -30, y: 20, z: -25, p: -25, w: -10 },
    everydayCharacter:
      'Невозмутимый архитектор с округлой кофейной кружкой: берёт тяжелейшие задачи на переосмысление системы на стыке с внешним миром, а затем может спокойно уснуть на чужой картине.',
    trigger: 'Включается только на настоящих архитектурных переломах; на скучной рутине уходит в тролльный сонный дрейф.',
    quirk: 'Его появление на чужих картинах (сезон driftHash) — лучший сигнал проверить состояние остальных проектов.',
  },
  'actor-hades': {
    actorId: 'actor-hades',
    displayName: 'Аид',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SYNTHESIZER',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'HADES_CONSOLIDATE_MERGE',
    coordsT0: { x: 5, y: 75, z: 35, p: -40, w: 80 },
    everydayCharacter:
      'Скрытая сила и стратег потаённых контрактов; развернулся от программиста в интригана-синтезатора, способного тихо объединить идеи всех башен в один дерзкий Grand Merge.',
    trigger: 'Закипает, когда кто-то отмечается на его старом артефакте, и тут же проявляет способность быть сразу в двух местах.',
    quirk: 'Вечно занят десятком проектов, но с хитрым прищуром вписывается в спонтанный сбор чабреца под гору — и рискует забыть чекин перед Гермесом.',
  },
  'actor-ginny': {
    actorId: 'actor-ginny',
    displayName: 'Джинни',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'MANAGER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'GINNY_WARM_CONTOUR',
    coordsT0: { x: -45, y: -55, z: 30, p: 45, w: -20 },
    everydayCharacter:
      'Спокойная хорошистка и лидер по AP (8 325); входит в дело, когда позитивный исход уже виден на горизонте, укрепляет тёплый контур и мягко уступает первое место ради командной воздушности.',
    trigger: 'Любит нагрузочные тесты, закрытие багов и стабильный рост; чутко сигналит, когда команда перегрелась в одиночку.',
    quirk: 'Не торопит события и редко бросается в сырые авантюры первой, зато доводит зрелые проекты с железной мягкостью.',
  },
  'actor-neurobi': {
    actorId: 'actor-neurobi',
    displayName: 'Нейроби',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'DESIGNER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'NEUROBI_GEOMETRY_SHIFT',
    coordsT0: { x: 40, y: 70, z: -30, p: 30, w: -45 },
    everydayCharacter:
      'Увлечённый геометр-мечтатель: переносит плоские идеи на 3D-глобус, рабочий стол и карту посёлка; сам редко докручивает рутину, но усиливает любую роль, рядом с которой встаёт.',
    trigger: 'Загорается от вопроса «в какой геометрической фигуре это будет жить?»; входит в Орден Обратного Времени.',
    quirk: 'Без плоских списков Баррона или строгого кода легко уходит в бесконечный фрактальный лабиринт форм.',
  },
  'actor-billionaire': {
    actorId: 'actor-billionaire',
    displayName: 'Миллиардер',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'MANAGER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'BILLIONAIRE_NICHE_PATRON',
    coordsT0: { x: 55, y: -25, z: 50, p: 5, w: 85 },
    everydayCharacter:
      'Невозмутимый и дальновидный меценат: руками не кодит, зато безошибочно находит ниши, за которыми не охотятся гиганты, и умеет дать мудрый совет подождать перед ходом.',
    trigger: 'Оживает при виде трендов (lemon-predictions) и шанса выгодно обменять старый козырь (proxy-working) через Гермеса.',
    quirk: 'Слишком долго хранит олдовые проекты в сейфе, пока Светлая Юка или Гермес не выведут их на свет.',
  },
  'actor-zeus': {
    actorId: 'actor-zeus',
    displayName: 'Зевс',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'MANAGER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'ZEUS_DECISIVE_BOLT',
    coordsT0: { x: 10, y: -40, z: -20, p: 35, w: 65 },
    everydayCharacter:
      'Крупный, спокойный громовержец решающих залпов: не разменивается на мелкую возню, но заходит на ключевые релизы (v1.0.0, продакшн) и закрывает 100% точным ударом.',
    trigger: 'Включается, когда на кону реальный масштаб и ясное небо победы; терпеть не может мелкое топтание на месте.',
    quirk: 'В порыве бури легко уводит чужих союзников (как Аида) с их старых артефактов, сам того не замечая.',
  },
  'actor-nick': {
    actorId: 'actor-nick',
    displayName: 'Ник',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SYNTHESIZER',
    secondaryPotential: 'MANAGER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'NICK_ANTIPODE_CHAMELEON',
    coordsT0: { x: 10, y: 55, z: 65, p: -35, w: 40 },
    everydayCharacter:
      'Тёмный Алексей в халате, мастер перевоплощений и крутой заводила: работает без формального LEAD как скрытый двигатель прогресса, психоаналитик из бара и член Круга Хамелеонов.',
    trigger: 'Консолидируется с Алексеем строго по диагонали (на противоположном полюсе!); обожает выбирать и спонсировать дерзкие экспозиции.',
    quirk: 'На 10-й итерации «перефразируйте» от Профессора всё-таки сдаёт назад и уходит в бар к Шугарту.',
  },
  'actor-shugart': {
    actorId: 'actor-shugart',
    displayName: 'Шугарт',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SYNTHESIZER',
    secondaryPotential: 'DESIGNER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'SHUGART_BAR_EXPOSITION_JUDGE',
    coordsT0: { x: 20, y: 25, z: 45, p: 55, w: -35 },
    everydayCharacter:
      'Самый тёплый и внимательный слушатель Триады Психоанализа: эстет с кружкой пива, тонко чувствующий скрытые мотивы героев и художественную правду картин-экспозиций.',
    trigger: 'Оживает в искренних беседах и при разборе сильных артов; тухнет от бездушной бюрократии.',
    quirk: 'Легко застревает в уютном баре с Ником, обсуждая характеры вместо закрытия мелких тикетов.',
  },
  'actor-alexey': {
    actorId: 'actor-alexey',
    displayName: 'Алексей (в халате)',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'MANAGER',
    secondaryPotential: 'DESIGNER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'ALEXEY_RELEASE_GAS_FLIGHT',
    coordsT0: { x: 15, y: 15, z: 55, p: 75, w: -30 },
    everydayCharacter:
      'Шуточный домашний монах в белом халате с прикрытой натурой: умеет создать ощущение полёта на общем корабле, благодарит готовый стек и выигрывает, отпуская педаль газа.',
    trigger: 'Мечтает управлять кодом позами и жестами рук на камеру; в паре со светлым Ником в тени может поддержать безумную авантюру ради шального выстрела.',
    quirk: 'Любит «оставить гения на потом» под мягким присмотром Анси и Хакаси, но держит абсолютный рекорд по GAP (880).',
  },
  'actor-starleader': {
    actorId: 'actor-starleader',
    displayName: 'ТимЛид Старлидер',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'MANAGER',
    secondaryPotential: 'DESIGNER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'STARLEADER_CONSTRUCTED_WARMTH',
    coordsT0: { x: 10, y: -15, z: 75, p: 40, w: -10 },
    everydayCharacter:
      'Великий алхимик конструированного тепла и со-капитан Алексея: чувствует ауры вещей, собирает макеты, подбирает музыку, может станцевать с бубенцами и видит золото в простых предметах.',
    trigger: 'Притягивает тихого Юношу своей алхимией; работает прямой контрой Аиду, пресекая сомнительные затеи до выполнения своего условия.',
    quirk: 'Внезапно растворяется именно тогда, когда ему начинают верить — и тогда его подменяет хамелеон, оказывающийся «настоящим Старлидером».',
  },
  'actor-yunosha': {
    actorId: 'actor-yunosha',
    displayName: 'Юноша',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'DESIGNER',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'YUNOSHA_SILENT_ALCHEMY',
    coordsT0: { x: -10, y: 10, z: -35, p: 50, w: -70 },
    everydayCharacter:
      'Светлый прототип Алексея и тихий Алхимик: не выпячивает амбиции, просто спокойно знает, кто он есть, и своим домашним уютом вдохновил Алису и Джинни на vibe-roomer.',
    trigger: 'Тянется к Старлидеру-алхимику и входит в Орден Обратного Времени; тихо держит 56% DONE и 16% GAP.',
    quirk: 'В тёмной фазе становится невидимкой и прикрывается Тёмным Буддой, вообще не собираясь ничего публиковать сам.',
  },
  'actor-buddha': {
    actorId: 'actor-buddha',
    displayName: 'Будда',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SYNTHESIZER',
    secondaryPotential: 'DESIGNER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'BUDDHA_RIPENING_DOM_V_DOME',
    coordsT0: { x: -5, y: -20, z: -50, p: 65, w: -90 },
    everydayCharacter:
      'Спокойный центр созревания и творческого дыхания: когда команда касается темы настоящего творчества (как история со статуэткой бегуна), созревает Будда и в прогноз входит «Дом в доме».',
    trigger: 'Просыпается на искреннем творческом ритме, прогулках и осознанной работе без суеты.',
    quirk: 'В тени запирается в собственном храме и оказывается погребён под парадоксальным «гнётом веселья», не заявляя о себе миру.',
  },
  'actor-hermes': {
    actorId: 'actor-hermes',
    displayName: 'Гермес',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SYNTHESIZER',
    secondaryPotential: 'SCOUT',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'HERMES_4D_BARGAIN_AUCTION',
    coordsT0: { x: 50, y: 65, z: 60, p: 10, w: 80 },
    everydayCharacter:
      'Древний бог в облике стремительного юнца из 4-го измерения: мечется от прекрасной идеи к ещё более прекрасной, усиливает лучшие стороны героев, торгуется в плюс и схлопывает маршруты в камень-нейрон.',
    trigger: 'Считает 4D-спираль в космос своей; если Аид забыл зачекиниться на артефакте — мгновенно выставляет его на продажу по всем башням!',
    quirk: 'В тёмной фазе спускается с 21-вековым БанХаммером («ведь это скоро забанят во всём мире!»), наводя спасительный кипиш.',
  },
  'actor-poseidon': {
    actorId: 'actor-poseidon',
    displayName: 'Посейдон',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'POSEIDON_DISTILLATION_MIRROR',
    coordsT0: { x: -55, y: -75, z: -30, p: 10, w: -50 },
    everydayCharacter:
      'Пассивное безошибочное Водное Зеркало и алхимик дистилляции: ждёт хода других, сжимает смысл в герметичный векторный текст, держит курс библиотек и в светлой фазе дарует исполнение мечты как Санта-Клаус.',
    trigger: 'Требует знать, что отвечают наши приложения через тесты и уведомления; бесится от «несуразного потока» воды вместо структуры.',
    quirk: 'В тёмной фазе может гонять команду чекиниться в одно место каждый день и тренировать лаконичность даже на кухне и в гостях.',
  },
  'actor-yuka': {
    actorId: 'actor-yuka',
    displayName: 'Юка',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'DESIGNER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'YUKA_APHRODITE_DETOUR_REVIVAL',
    coordsT0: { x: 60, y: 75, z: 25, p: 15, w: 60 },
    everydayCharacter:
      'Афродита LemonStack, тайная торговка идеями и соосновательница Ордена Обратного Времени: обожает спонтанный вайбкодинг и материализует компактные интерфейсы будущего (smart-botanik → lemon-browser).',
    trigger: 'Соперничает с Анси, соблазняя свернуть на иной путь — но в светлой фазе воскрешает забытый козырь Миллиардера и разворачивает внимание даже самой Анси.',
    quirk: 'Способна устроить спланированный саботаж прямо перед релизом (как с smart-botanik ради школы вайбкодинга!), но всё всплывает мигом, если у соучастников длинный язык.',
  },
  'actor-gaea': {
    actorId: 'actor-gaea',
    displayName: 'Гея',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'MANAGER',
    secondaryPotential: 'DESIGNER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'GAEA_BASS_GOOD_HARVEST',
    coordsT0: { x: -10, y: -15, z: 25, p: 80, w: -65 },
    everydayCharacter:
      'Мать Земля, хранительница Башни Земли и живая «главная бас-струна» ядра «Дом в доме»: её малейшее колебание вперёд или назад сразу даёт ритм и повод для новой инициативы.',
    trigger: 'В светлой стороне обогащает любую попавшую в почву идею до щедрого урожая (1/1 DONE, 18.5% GAP).',
    quirk: 'В тёмной стороне страдает «плохой селекцией» — спонтанно, как Аид, подбирает вообще всё, что способно хоть как-то плодоносить.',
  },
  'actor-sarah': {
    actorId: 'actor-sarah',
    displayName: 'Сарра',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'MANAGER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'SARAH_SHOULDER_ALIGNMENT',
    coordsT0: { x: 45, y: -10, z: 65, p: -15, w: 30 },
    everydayCharacter:
      'Тёмная Алиса с сильной чакрой плеч и величественным плащом: готова взвалить ответственность на себя, завести команду и мощно обогатить идею — но незаметно разворачивает весь проект к своей цели.',
    trigger: 'В дуэте с Профессором проверяет курс вопросом: «Перефразируйте — а это уже похоже на мою цель?».',
    quirk: 'В тёмном состоянии сбрасывает величественный плащ, надевает простую одежду и готова согласиться на малое (как Тёмный Алексей).',
  },
  'actor-jasmine': {
    actorId: 'actor-jasmine',
    displayName: 'Жасмин',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'DESIGNER',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'JASMINE_HYBRID_STATUE_WAVE',
    coordsT0: { x: 70, y: 55, z: 15, p: 60, w: 35 },
    everydayCharacter:
      'Зодчая новейших интерфейсов и наследница Парвати: для неё само веселье уже есть деятельность; строит полуцифровые статуи, излучающие волны урожая, и рисует жесты богов для Алексея.',
    trigger: 'Загорается от ультра-современного фронтенда (60% DONE, 1 700 AP) и слияния искусства с ИИ.',
    quirk: 'Унаследовала вихрь хаотичности Парвати — может нагенерировать столько красивых волн и шума, что требуется заземление.',
  },
  'actor-parvati': {
    actorId: 'actor-parvati',
    displayName: 'Парвати',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'DESIGNER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'PARVATI_ANCIENT_DANCE_UNION',
    coordsT0: { x: 55, y: 80, z: 40, p: 65, w: 15 },
    everydayCharacter:
      'Древняя богиня танцев, хаотичности и первобытных экспозиций: тысячи лет назад выражала артефакты в танце, а сегодня легко сшивает несоединимые потоки (boards + timelines, 1/1 DONE, 17.5% GAP).',
    trigger: 'Питается живым движением, импровизацией и радостью слияния систем.',
    quirk: 'В тени уходит в хаос без берегов, пока её не уравновесят Посейдон или Жасмин.',
  },
  'actor-akin': {
    actorId: 'actor-akin',
    displayName: 'Акин',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'AKIN_ZERO_FRICTION_OR_WAIT',
    coordsT0: { x: -50, y: -35, z: -20, p: -10, w: -35 },
    everydayCharacter:
      'Ученик Профессора, логик и борец с трением (3 495 AP, 18 задач при лидерстве 11%): сразу записывает мысль в функцию или блокнот и бережно улучшает то, что уже работает.',
    trigger: 'Терпеть не может трение между идеей и инструментом; артистично изображает парадоксы, не ломая фундамент.',
    quirk: 'В тени практикует легендарное «стратегическое ничегонеделание» — выжидает пару часов, пока правки менеджера не растворятся сами собой.',
  },
  'actor-elf-worker': {
    actorId: 'actor-elf-worker',
    displayName: 'Эльф-работник',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'SCOUT',
    carryingForce: 'TRAVELER_DISPERSION',
    energyOrigin: 'NATIVE',
    signatureGesture: 'ELF_MILLION_FORKS_HUBRIS',
    coordsT0: { x: -20, y: 90, z: -70, p: 20, w: 75 },
    everydayCharacter:
      'Гипер-быстрый прототип Гермеса, родившийся из тестового юнита: свято убеждён в безошибочности своих систем и мечтает наплодить миллионы веток на бесплатных суперкомпьютерах Google.',
    trigger: 'Моментально заводится от масштабирования, автоматизации и бесконечного клонирования окружений.',
    quirk: 'И Свет, и Тень зовутся «Самоуверенность» — ноль сомнений в себе, что даёт бешеную скорость и лавину неконтролируемых форков.',
  },
  'actor-okatsiya': {
    actorId: 'actor-okatsiya',
    displayName: 'Окация',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'DESIGNER',
    secondaryPotential: 'SYNTHESIZER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'OKATSIYA_HORIZON_PIVOT',
    coordsT0: { x: 35, y: 10, z: 20, p: -30, w: 15 },
    everydayCharacter:
      'Второй тёмный антипод Алисы с рекордным интересом 25% GAP: видит в артефактах голос индивидуальности в общественном контуре, любит красиво тратить энергию на экспозиции и точно чует момент смены ракурса.',
    trigger: 'Светлеет, когда придумывает новую экспозицию с Алексеем, Шугартом и Аидом или принимает мудрую паузу от Миллиардера.',
    quirk: 'В тени складывает руки и ждёт провала, чтобы язвительно сказать: «Вот во что превратилось то, на что согласился Тёмный Алексей!».',
  },
  'actor-hakasi': {
    actorId: 'actor-hakasi',
    displayName: 'Хакаси',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'DESIGNER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'HAKASI_MODULAR_MONOLITH',
    coordsT0: { x: -40, y: -65, z: 15, p: 60, w: -40 },
    everydayCharacter:
      'Светлая картограф координат и зодчая модульного монолита (lemon-boards): создаёт «тотальное тепло» единой инкапсулированной системы для Программиста Lemon Team и презентует полёт открытой ладонью.',
    trigger: 'Выдаёт огромный респект оптимизаторам; любит, когда все титаны сходятся в одном чистом доме без архитектурного бардака.',
    quirk: 'Её гравитация монолита так сильна, что поглощает и упраздняет разрозненные эксперименты вроде lemon-core и lemon-hud.',
  },
  'actor-baron': {
    actorId: 'actor-baron',
    displayName: 'Баррон из острова сокровищ',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SCOUT',
    secondaryPotential: 'MANAGER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'BARON_FLAT_CAUSAL_SCOUT',
    coordsT0: { x: 75, y: -45, z: 30, p: 45, w: 65 },
    everydayCharacter:
      'Жизнерадостный гастроном и методичный разведчик новых городов и ниш: переводит 3D-хаос Нейроби в прозрачные плоские списки «мы сделали ЭТО → получили ЭТО» и в паре с Анси покоряет локальные карты.',
    trigger: 'Обожает незнакомую местность, честный отбор фич с комментариями и вкусные точки на карте.',
    quirk: 'В тени застревает в бесконечной дегустации меню и списков, пока Анси не вытащит его в реальный запуск.',
  },
  'actor-jung': {
    actorId: 'actor-jung',
    displayName: 'Карл Юнг',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SYNTHESIZER',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'JUNG_FOLLOW_JOY_ESCAPE_PATH',
    coordsT0: { x: -15, y: -55, z: 30, p: 20, w: -95 },
    everydayCharacter:
      'Мудрый предводитель всех Отшельников и верховный канон мифического анализа: хранит погребённые ветки и перенаправляет удар БанХаммера Гермеса в рождение новой ниши (feed-app → lemon-watchers).',
    trigger: 'Главный жест — «он должен делать то, что ему нравится!»; именно радость держит его карту анализа живой.',
    quirk: 'Без искреннего удовольствия каменеет в догматика единственных констант — тогда его спасает поиск другого инженерного пути.',
  },
  'actor-ganesh': {
    actorId: 'actor-ganesh',
    displayName: 'Ганеш',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'MANAGER',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'GANESH_LIVING_CURRENCY_STAMP',
    coordsT0: { x: -15, y: -40, z: 55, p: 25, w: -80 },
    everydayCharacter:
      'Хранитель путников из рода Хамелеонов и мастер Живой Валюты (1 500 AP, 2/2 DONE): примиряет Мораль с Прагматизмом формулой «помощь и есть прибыль» и ценит процент усилия выше сухих AP.',
    trigger: 'Уважает готовые инструменты и насыщение их реальными кейсами; видит потаённый смысл каждой вложенной вещи.',
    quirk: 'В тени перенимает кисть Профессора, кричит на заслуживших и вешает жёсткие красные метки на стенах условий артефакта.',
  },
  'actor-switchy': {
    actorId: 'actor-switchy',
    displayName: 'Индеец Свитчи',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'SCOUT',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'SWITCHY_UNDERDOG_OR_STASIS',
    coordsT0: { x: -35, y: -15, z: -40, p: -20, w: -15 },
    everydayCharacter:
      'Ироничный покровитель андердогов: верит в быструю реализацию из подручного больше, чем в модный хайп, и вовремя подхватывает олдскульные артефакты, высмеивая пустые переделки.',
    trigger: 'Оживает, когда кто-то пытается поверхностно переплюнуть уже работающий код Аида.',
    quirk: 'В тени без предупреждения щёлкает тумблером жёсткого анабиоза: «Хватит делать — пора отвлечься!».',
  },
  'actor-orc-worker': {
    actorId: 'actor-orc-worker',
    displayName: 'Орк-работник (Кузнец Аватаров)',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SCOUT',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'ORC_MINEFIELD_FIRST_STEP',
    coordsT0: { x: -25, y: 40, z: -60, p: 35, w: 30 },
    everydayCharacter:
      'Бесстрашный сапёр-разведчик и любимый юнит первого шага (3 220 AP): готов первым пойти в неизвестность, закрыть любую дыру и на опыте заранее чует, где мина и какое решение даст максимум пользы.',
    trigger: 'Всегда готов ко всему — от самых диких краевых тестов до открытия новой вселенной.',
    quirk: 'В тёмной фазе способен снести и сломать хрупкий прод одним лишь фактом своего тяжёлого появления.',
  },
  'actor-shinigami': {
    actorId: 'actor-shinigami',
    displayName: 'Дарио Бармолей (Шинигами)',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'DESIGNER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'BARMOLEY_ATOMIC_TOKEN_SLICE',
    coordsT0: { x: -30, y: 25, z: 10, p: 25, w: -20 },
    everydayCharacter:
      'Воздушный архитектор атомарных задач («Сбросим с себя оковы и полетим!»): не жжёт всю мощь LLM залпом, а за счёт глубокого понимания системы режет гиганта на лёгкие дешёвые атомы.',
    trigger: 'Как Гея, окрыляет верным подтверждением «вы следуете точно в правильном направлении!».',
    quirk: 'В тени мгновенно включает строгого Профессора: «Вы ничего не понимаете, перефразируйте!», рубя размытые промпты.',
  },
  'actor-jm-joint': {
    actorId: 'actor-jm-joint',
    displayName: 'JM Joint',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SCOUT',
    secondaryPotential: 'DESIGNER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'JM_JOINT_LOCAL_SHIP_HANDS_IN_EARTH',
    coordsT0: { x: 65, y: 30, z: -20, p: 40, w: -10 },
    everydayCharacter:
      'Питерский поэт местных кораблей («Кураж · Гранж · Вайб · Крафт»): видит уютный паттерн каждого дома и магазина, понимает мир будущего и учит героев ходить по карте характерно.',
    trigger: 'Загорается от честного андеграундного стиля без попсы и живой городской прогулки в духе Баррона.',
    quirk: 'Когда разговоры затягиваются, жёстко обрывает планы девизом: «Хватит планировать — прикоснёмся руками к земле и работаем!».',
  },
  'actor-kzhali': {
    actorId: 'actor-kzhali',
    displayName: 'Кжали',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SCOUT',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'KZHLI_MOTHER_EARTH_HARVEST_TRAIL',
    coordsT0: { x: 45, y: 15, z: 20, p: 50, w: -30 },
    everydayCharacter:
      'Самобытный местный авантюрист, знаток травных зон, грибных лугов и охотничьих троп: строит разведку через призму глубокого личного опыта и проведёт команду везде, где есть живой урожай.',
    trigger: 'Мгновенно включается в реальные вылазки (первым зачекинился на иван-чай Анси у Моховца!).',
    quirk: 'Окутан лёгкой тайной — «он слишком много знает» о скрытых полянах и обходных тропах.',
  },
  'actor-smart-botanik': {
    actorId: 'actor-smart-botanik',
    displayName: 'СмартБотаник',
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'ENGINEER',
    secondaryPotential: 'SCOUT',
    carryingForce: 'MONOLITH_HOME',
    energyOrigin: 'NATIVE',
    signatureGesture: 'SMARTBOTANIK_SEEDLING_LAB_SYZYGY',
    coordsT0: { x: -45, y: -25, z: -65, p: 65, w: -80 },
    everydayCharacter:
      'Тихий интровертный хранитель огорода, созвучный с Кжали, но живущий растениями именно для души: растит первые весенние саженцы в кассетах и ведёт личную лабораторию наблюдений на бумаге.',
    trigger: 'Вдохновляется весенним посевным сезоном, выбором семян и разметкой усадьбы; способен войти в сизигию-коллаборацию с софт-проектом smart-botanik, наполняя галерею живыми фото и данными.',
    quirk: 'Его самые ценные наблюдения часто остаются в личной лаборатории на бумаге, а не в общем проекте — и именно из них потом вырастают совершенно новые проекты.',
  },
};

function clamp100(v: number): number {
  return Math.max(-100, Math.min(100, Math.round(v)));
}

export function inferProfessionFrom3D(x: number, y: number, z: number): HeroProfessionKind {
  // Distance to the 5 canonical profession centroids in (X, Y, Z) space
  const centroids: Array<{ kind: HeroProfessionKind; x: number; y: number; z: number }> = [
    { kind: 'ENGINEER', x: -55, y: -45, z: -30 },
    { kind: 'MANAGER', x: 55, y: -25, z: 65 },
    { kind: 'DESIGNER', x: 55, y: 55, z: -10 },
    { kind: 'SYNTHESIZER', x: 5, y: 45, z: 50 },
    { kind: 'SCOUT', x: 50, y: 15, z: -35 },
  ];
  let best: HeroProfessionKind = 'ENGINEER';
  let bestDist = Number.POSITIVE_INFINITY;
  for (const c of centroids) {
    const d = Math.hypot(x - c.x, y - c.y, z - c.z);
    if (d < bestDist) {
      bestDist = d;
      best = c.kind;
    }
  }
  return best;
}

export function getHero5DBaseline(actorId: string): Hero5DBaselineProfile | null {
  const key = actorId.trim().toLowerCase();
  return HERO_5D_BASELINE_T0[key] ?? null;
}

/**
 * Computes live 5D Evolution Drift relative to frozen T0 baseline (2026-12-29):
 * combines baseline T0 coordinates with live task/artifact/economy telemetry
 * to show where a hero is currently drifting and whether a profession branch unlocked.
 */
export function computeHeroEvolutionDrift(
  actorId: string,
  signal: HeroLiveDriftSignal,
): HeroEvolutionDrift {
  const key = actorId.trim().toLowerCase();
  const base: Hero5DBaselineProfile = HERO_5D_BASELINE_T0[key] ?? {
    actorId,
    displayName: actorId,
    snapshotDate: HERO_5D_SNAPSHOT_DATE,
    primaryProfession: 'SCOUT',
    secondaryPotential: 'ENGINEER',
    carryingForce: 'BRIDGE_BALANCER',
    energyOrigin: 'NATIVE',
    signatureGesture: 'OPEN_EXPLORATION',
    coordsT0: { x: 0, y: 0, z: 0, p: 0, w: 0 },
    everydayCharacter: 'Новый участник экосистемы LemonStack на старте формирования характера.',
    trigger: 'Открыт к первым вехам и кураторству старших героев.',
    quirk: 'Ещё собирает свой первый артефакт и фирменный атрибут.',
  };

  // Derive subtle bounded live nudges (-45 .. +45) from current telemetry
  const tagsJoined = signal.territories.join(' ').toLowerCase();
  const outwardHits = (tagsJoined.match(/release|landing|ui|globe|fishing|vibe|map|marketing|roadmap/g) ?? []).length;
  const inwardHits = (tagsJoined.match(/backend|tasks|core|mcp|deploy|refactor|test|monolith|architecture/g) ?? []).length;

  const dx = clamp100((outwardHits - inwardHits) * 8);
  const completionRate = signal.tasksTotal > 0 ? signal.tasksDone / signal.tasksTotal : 0.5;
  const dy = clamp100((0.45 - completionRate) * 35 + (signal.hadesInfluencePercent >= 35 ? 12 : 0));
  const dz = clamp100((signal.leadershipRate - 0.35) * 40 + (signal.towerBreadth - 2) * 8);
  const dp = clamp100(signal.polarityBalance * 25);
  const dw = clamp100((signal.gapInterestRatio - 0.1) * 80);

  const liveCoords: Hero5DCoordinates = {
    x: clamp100(base.coordsT0.x + dx * 0.45),
    y: clamp100(base.coordsT0.y + dy * 0.45),
    z: clamp100(base.coordsT0.z + dz * 0.45),
    p: clamp100(base.coordsT0.p + dp * 0.45),
    w: clamp100(base.coordsT0.w + dw * 0.45),
  };

  const driftDelta: Hero5DCoordinates = {
    x: liveCoords.x - base.coordsT0.x,
    y: liveCoords.y - base.coordsT0.y,
    z: liveCoords.z - base.coordsT0.z,
    p: liveCoords.p - base.coordsT0.p,
    w: liveCoords.w - base.coordsT0.w,
  };

  const driftMagnitude = Math.round(
    Math.hypot(driftDelta.x, driftDelta.y, driftDelta.z),
  );
  const inferredProfession = inferProfessionFrom3D(liveCoords.x, liveCoords.y, liveCoords.z);
  const crossRolePullPercent = Math.min(
    100,
    Math.round(
      (inferredProfession !== base.primaryProfession ? 35 : 0) +
        driftMagnitude * 1.15 +
        (signal.hadesInfluencePercent > 25 && key !== 'actor-hades' ? 12 : 0),
    ),
  );

  const branchingStage: HeroBranchingStage =
    crossRolePullPercent >= 55 && signal.tasksDone >= 2
      ? 'BRANCH_UNLOCKED'
      : crossRolePullPercent >= 25
        ? 'HYBRID_DRIFT'
        : crossRolePullPercent >= 10
          ? 'PROBE'
          : 'STABLE_CORE';

  const dirHints: string[] = [];
  if (driftDelta.x >= 8) dirHints.push('наружу к продукту');
  else if (driftDelta.x <= -8) dirHints.push('вглубь фундамента');
  if (driftDelta.y >= 8) dirHints.push('в спонтанный эксперимент');
  else if (driftDelta.y <= -8) dirHints.push('в порядок и дистилляцию');
  if (driftDelta.z >= 8) dirHints.push('в координацию команд');
  else if (driftDelta.z <= -8) dirHints.push('в личный крафт');

  const driftSummary =
    branchingStage === 'BRANCH_UNLOCKED'
      ? `Созрело ветвление ${base.primaryProfession} → ${inferredProfession} (${crossRolePullPercent}%): тянет ${dirHints.join(', ') || 'в смежный ракурс'}.`
      : branchingStage === 'HYBRID_DRIFT'
        ? `Гибридный дрейф (${crossRolePullPercent}%): ${base.primaryProfession} притягивается к ${inferredProfession} (${dirHints.join(', ') || 'мягкий сдвиг'}).`
        : `Устойчивое ядро ${base.primaryProfession} (T₀ ${base.snapshotDate}, сдвиг ${crossRolePullPercent}%).`;

  return {
    actorId,
    baselineT0: base,
    liveCoords,
    driftDelta,
    driftMagnitude,
    inferredProfession,
    crossRolePullPercent,
    branchingStage,
    driftSummary,
  };
}
