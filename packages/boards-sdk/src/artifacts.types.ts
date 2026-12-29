export type HeroStylePolarity = 'LIGHT' | 'DARK';

export type ArtifactState =
  | 'ACTIVE'
  | 'DORMANT'
  | 'MUTATED'
  | 'HARVEST_READY'
  | 'SYNTHESIZED';

export type ArtifactLifecyclePhase =
  | 'FORGE'
  | 'RELEASE_MONUMENT'
  | 'MAINTENANCE'
  | 'ENTROPY_TAKEOVER'
  | 'SUPERSEDED_LEGACY';

export type ArtifactConceptTier =
  | 'SURFACE'
  | 'FEATURE'
  | 'ARCHITECTURE'
  | 'SYNTHESIS';

export type ArtifactTouchKind =
  | 'REFRESH'
  | 'TAKEOVER'
  | 'ENTROPY_CLAIM'
  | 'BLESS'
  | 'CONSOLIDATE'
  | 'REVISIT'
  | 'COUNTER_IMPULSE';

export interface ArtifactCounterImpulseRecord {
  source: 'INTERNAL_OVERKILL' | 'PREDICTOR_WORLD';
  reason: string;
  supersededByArtifactId?: string | null;
  referenceSeeds: string[];
  recordedAt: string;
}

export interface SymbolicCipherMirrorPair {
  darkActorId: string;
  darkActorName: string;
  darkStyleName: string;
  lightActorId: string;
  lightActorName: string;
  lightStyleName: string;
  /** Shared mirror intensity (0..100): the deeper the dark shadow, the brighter the mirrored light pole. */
  mirrorRatioPercent: number;
  narrativeContrast: string;
}

export interface SymbolicVisualCipher {
  cipherHash: string;
  worldSignal: string | null;
  polarityVector: Array<{
    actorId: string;
    actorName: string;
    polarity: HeroStylePolarity;
    styleName: string;
    weightPercent: number;
    accentColor: string;
  }>;
  mirrorPairs: SymbolicCipherMirrorPair[];
  visualKeyFormula: string;
  scenePrompt: string;
}

export interface HeroStyleSide {
  /** Human-readable archetype name (e.g. "Ковбой", "Отшельник", "Скряга", "Проклятие компании"). */
  name: string;
  /** Visual motif token used by procedural SVG renderer and AI image prompt generator. */
  motifToken: string;
  /** Short poetic description of the detail added onto the abstract artifact. */
  detailHint: string;
  /** Hex accent color for this side of the hero's style. */
  accentColor: string;
}

export interface HeroPolarityStyleProfile {
  actorId: string;
  displayName: string;
  /** Unisex signature wearable/prop that any other hero can equip during a Syzygy cross-prism. */
  wearableItem: string;
  lightSide: HeroStyleSide;
  darkSide: HeroStyleSide;
}

export interface SyzygyPrismComposition {
  syzygyHash: string;
  subjectActorId: string;
  subjectName: string;
  prismActorId: string;
  prismName: string;
  prismPolarity: HeroStylePolarity;
  prismStyleName: string;
  equippedWearable: string;
  accentColor: string;
  headline: string;
  visualPrompt: string;
}

/** A permanent visual detail accumulated on the abstract evolving object. */
export interface ArtifactVisualLayer {
  id: string;
  actorId: string;
  actorName: string;
  polarity: HeroStylePolarity;
  styleName: string;
  motifToken: string;
  detailHint: string;
  accentColor: string;
  phase: ArtifactLifecyclePhase;
  taskKey?: string | null;
  note?: string | null;
  addedAt: string;
}

export interface ArtifactVisualSeed {
  baseAccent: string;
  branchAccent: string | null;
  growthAngle: number;
  ringsCount: number;
  paradoxIndex: number;
}

export interface ArtifactTouch {
  id: string;
  artifactId: string;
  actorId: string;
  actorName: string;
  polarity: HeroStylePolarity;
  touchKind: ArtifactTouchKind;
  reaction: string;
  comment: string;
  taskKey?: string | null;
  timestamp: string;
}

export interface LivingArtifact {
  id: string;
  boardId: string;
  collectionId: string;
  projectSlug: string | null;
  parentArtifactId: string | null;
  mergedFromIds: string[];
  title: string;
  lore: string;
  significance: string;
  originDate: string;
  originActorId: string;
  dominantActorId: string;
  conceptTier: ArtifactConceptTier;
  lifecyclePhase: ArtifactLifecyclePhase;
  state: ArtifactState;
  entropyScore: number;
  lastOriginTouchAt: string;
  lastTouchAt: string;
  stateHash: string;
  driftHash: string | null;
  visualSeed: ArtifactVisualSeed;
  visualLayers: ArtifactVisualLayer[];
  touches: ArtifactTouch[];
  tags: string[];
  /** Preserved golden references from "olds" when an artifact is superseded by an overkill/counter-impulse. */
  referenceSeeds?: string[];
  counterImpulse?: ArtifactCounterImpulseRecord | null;
}

export interface CreateLivingArtifactInput {
  id?: string;
  boardId: string;
  collectionId: string;
  projectSlug?: string | null;
  title: string;
  lore: string;
  significance: string;
  originActorId: string;
  originActorName?: string;
  originPolarity?: HeroStylePolarity;
  conceptTier?: ArtifactConceptTier;
  lifecyclePhase?: ArtifactLifecyclePhase;
  originDate?: string;
  tags?: string[];
  taskKey?: string | null;
}

export interface ApplyArtifactTouchInput {
  id?: string;
  actorId: string;
  actorName?: string;
  polarity: HeroStylePolarity;
  touchKind: ArtifactTouchKind;
  reaction: string;
  comment: string;
  taskKey?: string | null;
  timestamp?: string;
  /** Optional custom motif override if the hero invents a one-off detail. */
  customMotifToken?: string;
  /** Optional concept tier of the incoming move (enforces ConceptTier barrier). */
  incomingConceptTier?: ArtifactConceptTier;
  /** For COUNTER_IMPULSE: whether this overkill came from internal evolution or lemon-predictor world shift. */
  counterSource?: 'INTERNAL_OVERKILL' | 'PREDICTOR_WORLD';
  supersededByArtifactId?: string | null;
  referenceSeeds?: string[];
}

export interface HarvestSubArtifactInput {
  id?: string;
  title: string;
  lore?: string;
  significance?: string;
  initiatorActorId: string;
  initiatorActorName?: string;
  initiatorPolarity?: HeroStylePolarity;
  timestamp?: string;
  tags?: string[];
}

export interface SynthesizeMetaArtifactInput {
  id?: string;
  boardId: string;
  collectionId: string;
  title: string;
  lore: string;
  significance: string;
  synthesizerActorId: string;
  synthesizerActorName?: string;
  synthesizerPolarity?: HeroStylePolarity;
  projectSlug?: string | null;
  timestamp?: string;
  tags?: string[];
}

export interface ArtifactParadoxSummary {
  headline: string;
  lightCount: number;
  darkCount: number;
  paradoxIndex: number;
  uniqueHeroes: string[];
  promptFragments: string[];
}

export type AntipodeConsolidationMode =
  | 'HIDDEN_ENGINE'
  | 'CHAOTIC_BREAKDOWN'
  | 'UNCONSOLIDATED_MIRROR';

export interface AntipodeConsolidationResult {
  consolidated: boolean;
  mode: AntipodeConsolidationMode;
  alexeyPolarity: HeroStylePolarity;
  nickPolarity: HeroStylePolarity;
  headline: string;
  narrative: string;
}

export type HermesMarketVerdict =
  | 'RELIC_TRANSMUTATION_READY'
  | 'FOR_SALE_BY_HERMES'
  | 'BANHAMMER_OVERKILL_ALERT';

export interface HermesArtifactAssessment {
  verdict: HermesMarketVerdict;
  staleDays: number;
  headline: string;
  professorReframe: string;
  recommendedAction: string;
}

export type PoseidonMirrorState =
  | 'STILL_MIRROR'
  | 'DISTILLED_CRYSTAL'
  | 'MUDDY_STREAM'
  | 'STORM_OVERFLOW';

export interface PoseidonDistillationResult {
  mirrorState: PoseidonMirrorState;
  beforeLines: number;
  afterLines: number;
  compressionPercent: number;
  headline: string;
  schoolAdvice: string;
}

export interface ReverseTimeForecast {
  counterTimeOrder: string[];
  optimisticScore: number;
  mirrorPessimisticScore: number;
  counterfactualQuestion: string;
  worstCaseSignal: string;
  yukaTensionWithAnsy: string;
}

export type GaeaBassDirection = 'FORWARD_INITIATIVE' | 'REVERSE_INITIATIVE' | 'FLAT_SILENCE';

export interface GaeaBassOscillation {
  direction: GaeaBassDirection;
  delta: number;
  initiativeTriggered: boolean;
  polarityActive: HeroStylePolarity;
  headline: string;
  rhythmNote: string;
}

export type ExpositionEpochKind =
  | 'DANCE'
  | 'SCULPTURE'
  | 'PAINTING'
  | 'HYBRID_STATUE'
  | 'GOD_GESTURE_UI';

export interface ExpositionEpochSpec {
  epoch: ExpositionEpochKind;
  title: string;
  stewardActorIds: string[];
  harvestWaveHint: string;
}

export interface BaronFlatListEntry {
  actionDone: string;
  outcomeExpected: string;
  verdict: 'KEEP_BEST' | 'DROP_WORST' | 'SCOUT_NEXT';
  comment: string;
}

export interface JungOverkillRedirect {
  sourceArtifactId: string;
  overkillReason: string;
  hiddenDrivingForce: string;
  emergentNicheSlug: string;
  canonVerdict: string;
  escapePathHeadline: string;
}
