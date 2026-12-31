import { t } from "./i18n.ts";

// 役職の定義
export const ALL_ROLES = [
  "CREW", // 乗員 (人間陣営)
  "GNOSIA", // グノーシア (グノーシア陣営)
  "ENGINEER", // エンジニア (人間陣営)
  "DOCTOR", // ドクター (人間陣営)
  "GUARDIAN_ANGEL", // 守護天使 (人間陣営)
  "GUARD_DUTY", // 留守番 (人間陣営・2人ペア)
  "AC_FOLLOWER", // AC主義者 (グノーシア陣営・人間判定)
  "BUG", // バグ (第3陣営・人間判定・調査で蒸発)
] as const;

export type Role = (typeof ALL_ROLES)[number];

/** 役職ごとの数 */
export const countByRole = (
  countOf: (role: Role) => number,
): Record<Role, number> => ({
  CREW: countOf("CREW"),
  GNOSIA: countOf("GNOSIA"),
  ENGINEER: countOf("ENGINEER"),
  DOCTOR: countOf("DOCTOR"),
  GUARDIAN_ANGEL: countOf("GUARDIAN_ANGEL"),
  GUARD_DUTY: countOf("GUARD_DUTY"),
  AC_FOLLOWER: countOf("AC_FOLLOWER"),
  BUG: countOf("BUG"),
});

export type RoleInfo = {
  id: Role;
  name: string;
  shortName: string;
  side: "HUMAN" | "GNOSIA" | "BUG";
  /** 円グラフ・帯グラフ・札の色。暗い背景で隣どうしが見分けられるかを確かめてある (乗員だけは、目立たせない灰色) */
  color: string;
  description: string;
};

export const ROLE_DEFINITIONS: Record<Role, RoleInfo> = {
  CREW: {
    id: "CREW",
    name: t("乗員", "Crew Member", "Ŝipano"),
    shortName: t("乗", "Cr", "Ŝi"),
    side: "HUMAN",
    color: "#64748b",
    description: t(
      "能力を持たない一般乗員。人間陣営。",
      "A crew member with no special ability. On the human side.",
      "Ŝipano sen speciala kapablo. Sur la homa flanko.",
    ),
  },
  GNOSIA: {
    id: "GNOSIA",
    name: t("グノーシア", "Gnosia", "Gnosia"),
    shortName: t("グ", "Gn", "Gn"),
    side: "GNOSIA",
    color: "#ef4458",
    description: t(
      "人間を消滅させる敵。嘘をつくことができる。",
      "The enemy, who makes humans disappear. Can lie.",
      "La malamiko, kiu malaperigas homojn. Povas mensogi.",
    ),
  },
  ENGINEER: {
    id: "ENGINEER",
    name: t("エンジニア", "Engineer", "Inĝeniero"),
    shortName: t("エ", "En", "In"),
    side: "HUMAN",
    color: "#338ced",
    description: t(
      "毎晩1人を調査し、人間かグノーシアかを判別できる。",
      "Investigates one person each night and learns whether they are human or Gnosia.",
      "Ĉiunokte esploras unu personon kaj ekscias, ĉu tiu estas homo aŭ Gnosia.",
    ),
  },
  DOCTOR: {
    id: "DOCTOR",
    name: t("ドクター", "Doctor", "Doktoro"),
    shortName: t("ド", "Dr", "Dr"),
    side: "HUMAN",
    color: "#9887ef",
    description: t(
      "冷凍された人物が人間かグノーシアかを判別できる。",
      "Learns whether a person put into cold sleep was human or Gnosia.",
      "Ekscias, ĉu frostigita persono estis homo aŭ Gnosia.",
    ),
  },
  GUARDIAN_ANGEL: {
    id: "GUARDIAN_ANGEL",
    name: t("守護天使", "Guardian Angel", "Gardanĝelo"),
    shortName: t("守", "GA", "GA"),
    side: "HUMAN",
    color: "#d28e05",
    description: t(
      "毎晩1人を襲撃から守る。COはできない。",
      "Protects one person from attack each night. Cannot claim the role.",
      "Ĉiunokte protektas unu personon kontraŭ atako. Ne povas deklari sian rolon.",
    ),
  },
  GUARD_DUTY: {
    id: "GUARD_DUTY",
    name: t("留守番", "Guard Duty", "Deĵoranto"),
    shortName: t("留", "GD", "De"),
    side: "HUMAN",
    color: "#0aac23",
    description: t(
      "必ず2人で名乗り出る。絶対に人間であることが確定する。",
      "Always two people, who claim the role together. They are certain to be human.",
      "Ĉiam du personoj, kiuj deklaras la rolon kune. Ili certe estas homoj.",
    ),
  },
  AC_FOLLOWER: {
    id: "AC_FOLLOWER",
    name: t("AC主義者", "AC Follower", "AC-ano"),
    shortName: "AC",
    side: "GNOSIA",
    color: "#e76624",
    description: t(
      "グノーシアの勝利を望む人間。誰がグノーシアかは知らない。",
      "A human who wants the Gnosia to win. Does not know who the Gnosia are.",
      "Homo, kiu deziras la venkon de Gnosia. Ne scias, kiu estas Gnosia.",
    ),
  },
  BUG: {
    id: "BUG",
    name: t("バグ", "Bug", "Cimo"),
    shortName: t("バ", "Bug", "Ci"),
    side: "BUG",
    color: "#00a5a8",
    description: t(
      "単独生存勝利を目指す。襲撃耐性あり、調査されると消滅する。",
      "Wins alone by surviving. Immune to attack, but disappears when investigated.",
      "Venkas sola, se ĝi postvivas. Atakoj ne efikas, sed ĝi malaperas, kiam oni esploras ĝin.",
    ),
  },
};

/**
 * グラフに並べる順番。どの人のグラフでも同じ順にして、人どうしを見比べやすくする。
 * 敵 (グノーシア・バグ・AC主義者) を先にまとめるので、始まりから続く長さが、敵である確率になる
 */
export const ROLE_ORDER: ReadonlyArray<Role> = [
  "GNOSIA",
  "BUG",
  "AC_FOLLOWER",
  "ENGINEER",
  "GUARDIAN_ANGEL",
  "DOCTOR",
  "GUARD_DUTY",
  "CREW",
];

/** 名乗り出られる役職 */
export const CLAIMED_ROLES = ["ENGINEER", "DOCTOR", "GUARD_DUTY"] as const;
export type ClaimedRole = (typeof CLAIMED_ROLES)[number];

// 登場キャラクターのデフォルトプリセット
export type CharacterPreset = {
  id: string;
  name: string;
  defaultIncluded: boolean;
};

/** 参加者の名前。英語は英語版のゲームのつづりで、エスペラント語でも同じつづりを使う */
const CHARACTER_NAMES: ReadonlyArray<
  readonly [id: string, ja: string, en: string, eo?: string]
> = [
  ["player", "主人公", "Protagonist", "Ĉefrolulo"],
  ["setsu", "セツ", "Setsu"],
  ["gina", "ジナ", "Gina"],
  ["sq", "SQ", "SQ"],
  ["raqio", "ラキオ", "Raqio"],
  ["stella", "ステラ", "Stella"],
  ["shigemichi", "しげみち", "Shigemichi"],
  ["chipie", "シピ", "Chipie"],
  ["comet", "コメット", "Comet"],
  ["jonas", "ジョナス", "Jonas"],
  ["kukrushka", "ククルシカ", "Kukrushka"],
  ["otome", "オトメ", "Otome"],
  ["remnan", "レムナン", "Remnan"],
  ["sha_ming", "沙明", "Sha-Ming"],
  ["yuriko", "夕里子", "Yuriko"],
];

export const DEFAULT_CHARACTERS: ReadonlyArray<CharacterPreset> =
  CHARACTER_NAMES.map(([id, ja, en, eo = en]) => ({
    id,
    name: t(ja, en, eo),
    defaultIncluded: true,
  }));

/** 別の言語で保存した記録でも、いまの言語の名前で出す。自分で付けた名前はそのまま */
export function localizedName(
  { id, name }: { readonly id: string; readonly name: string },
): string {
  const names = CHARACTER_NAMES.find((names) => names[0] === id);
  return names?.slice(1).includes(name)
    ? DEFAULT_CHARACTERS.find((c) => c.id === id)?.name ?? name
    : name;
}

// ゲーム設定
export type GameSettings = {
  players: ReadonlyArray<{ id: string; name: string }>;
  roles: {
    gnosiaCount: number;
    hasEngineer: boolean;
    hasDoctor: boolean;
    hasGuardianAngel: boolean;
    hasGuardDuty: boolean;
    hasACFollower: boolean;
    hasBug: boolean;
  };
  allowHiddenRoles: boolean; // 真エンジニア/真ドクターがCOしない潜伏を許容するか
};

// プレイヤーの状態
export type PlayerStatus = "ALIVE" | "FROZEN" | "ATTACKED" | "DISAPPEARED";

// イベント種別
export type EventType =
  | "CO" // 役職名乗り出 (ENGINEER, DOCTOR, GUARD_DUTY)
  | "INVESTIGATION" // エンジニア調査結果
  | "DOCTOR_REPORT" // ドクター判定結果
  | "DEFINITE_LIE" // 嘘をついていることが確定
  | "VOTE" // コールドスリープ (投票)
  | "DISAPPEARANCE" // 消滅もしくは平和 (夜の出来事: 0〜2人消滅)
  | "GNOSIA_ATTACK" // グノーシア夜間襲撃対象指定 (自分G視点)
  | "GUARDIAN_GUARD" // 守護天使夜間護衛対象指定 (自分守護天使視点)
  | "ATTACK" // 襲撃・消滅 (夜) - 後方互換用
  | "NO_ATTACK" // 襲撃なし (守護天使護衛 / バグ襲撃) - 後方互換用
  | "DAY_CHANGE" // 翌日へ進行 (日付切り替え)
  | "NOTE"; // メモ・その他

// 調査・ドクター判定結果
export type ReportJudgement = "HUMAN" | "GNOSIA";

export type BaseGameEvent = {
  id: string;
  day: number;
  type: EventType;
};

export type COEvent = BaseGameEvent & {
  type: "CO";
  playerId: string;
  partnerPlayerId?: string | undefined; // 留守番CO時の2人目 (留守番COは2人ペア)
  claimedRole: "ENGINEER" | "DOCTOR" | "GUARD_DUTY";
};

export type InvestigationEvent = BaseGameEvent & {
  type: "INVESTIGATION";
  investigatorId: string;
  targetId: string;
  result: ReportJudgement;
};

export type DoctorReportEvent = BaseGameEvent & {
  type: "DOCTOR_REPORT";
  reporterId: string;
  targetId: string;
  result: ReportJudgement;
};

export type DefiniteLieEvent = BaseGameEvent & {
  type: "DEFINITE_LIE";
  targetId: string; // 嘘をついた（とされる）人
  witnessId: string; // 嘘に気づいた人 (自分 = "player", または夜の密告者)
  reason?: string | undefined; // 理由メモ (後方互換用)
};

export type VoteEvent = BaseGameEvent & {
  type: "VOTE";
  frozenPlayerId: string;
  votes?: Record<string, string> | undefined; // voterId -> targetId
};

// 消滅もしくは平和 (夜の出来事: 0〜2人消滅)
export type DisappearanceEvent = BaseGameEvent & {
  type: "DISAPPEARANCE";
  disappearedPlayerIds: ReadonlyArray<string>; // 0人(平和/犠牲者なし), 1人消滅, 2人消滅
  guardedPlayerId?: string | undefined; // 守護天使の護衛対象（自分視点などの任意情報）
};

// グノーシア夜間襲撃対象指定 (自分がグノーシアの場合の視点入力)
// グノーシアの襲撃 (グノーシア陣営しか知らない情報。推論には襲撃者と仲間の視点でのみ使う)
export type GnosiaAttackEvent = BaseGameEvent & {
  type: "GNOSIA_ATTACK";
  attackerId: string; // 襲撃したグノーシア。古いデータで未設定の場合は主人公 ("player")
  targetId: string; // 襲撃対象
};

/** 襲撃イベントの襲撃者 (古いデータで未設定なら主人公) */
export function getAttackerId(event: GnosiaAttackEvent): string {
  const { attackerId }: Partial<GnosiaAttackEvent> = event;
  return attackerId ?? "player";
}

// 守護天使の夜間護衛 (守った本人だけが知る情報。推論には守った人の視点でのみ使う)
export type GuardianGuardEvent = BaseGameEvent & {
  type: "GUARDIAN_GUARD";
  guarderId: string; // 守った人 (守護天使)。古いデータで未設定の場合は主人公 ("player")
  targetId: string; // 護衛対象
};

/** 護衛イベントの守った人 (古いデータで未設定なら主人公) */
export function getGuarderId(event: GuardianGuardEvent): string {
  const { guarderId }: Partial<GuardianGuardEvent> = event;
  return guarderId ?? "player";
}

/**
 * 読み込んだイベントを現在の形式にそろえる。
 * (古いデータの護衛・襲撃イベントには guarderId / attackerId が無いので主人公を補う)
 */
export function normalizeEvents(
  events: ReadonlyArray<GameEvent>,
): ReadonlyArray<GameEvent> {
  return events.map((ev) =>
    ev.type === "GUARDIAN_GUARD"
      ? { ...ev, guarderId: getGuarderId(ev) }
      : ev.type === "GNOSIA_ATTACK"
      ? { ...ev, attackerId: getAttackerId(ev) }
      : ev
  );
}

export type AttackEvent = BaseGameEvent & {
  type: "ATTACK";
  attackedPlayerId: string; // 消滅したプレイヤー (後方互換用)
};

export type NoAttackEvent = BaseGameEvent & {
  type: "NO_ATTACK";
  guardedPlayerId?: string | undefined; // 守護天使が護衛した対象（任意） (後方互換用)
  note?: string | undefined; // メモ (後方互換用)
};

export type DayChangeEvent = BaseGameEvent & {
  type: "DAY_CHANGE";
  note?: string | undefined; // メモ（「翌日へ」「夜の経過」など）
};

export type GameEvent =
  | COEvent
  | InvestigationEvent
  | DoctorReportEvent
  | DefiniteLieEvent
  | VoteEvent
  | DisappearanceEvent
  | GnosiaAttackEvent
  | GuardianGuardEvent
  | AttackEvent
  | NoAttackEvent
  | DayChangeEvent;

export type NewGameEvent =
  | (Omit<COEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<InvestigationEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<DoctorReportEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<DefiniteLieEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<VoteEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<DisappearanceEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<GnosiaAttackEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<GuardianGuardEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<AttackEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<NoAttackEvent, "id" | "day"> & { day?: number | undefined })
  | (Omit<DayChangeEvent, "id" | "day"> & { day?: number | undefined });

// 1つの配役パターン (World)
export type RoleAssignment = Record<string, Role>;

export type SolverResult = {
  totalPossibleWorlds: number;
  // 各プレイヤーの各役職確率 (0.0 - 1.0)
  roleProbabilities: Record<string, Record<Role, number>>;
  // 各プレイヤーのグノーシア確率 (0.0 - 1.0)
  gnosiaProbabilities: Record<string, number>;
  // 各プレイヤーの敵対確率 (グノーシア + AC主義者 + バグ)
  enemyProbabilities: Record<string, number>;
  // 確定情報
  definiteRoles: Record<string, Role>;
  // 矛盾・破綻しているか
  hasContradiction: boolean;
  contradictionReason?: string | undefined;
  // 有効な配役一覧（上位100件など）
  sampleWorlds: ReadonlyArray<RoleAssignment>;
  // SolverOptions.patternPlayerIds を指定したときの、その人物たちの役職の組み合わせごとの集計
  patterns?: ReadonlyArray<SolverPattern> | undefined;
};

/** 指定した人物たちの役職の組み合わせ1つ分の集計 */
export type SolverPattern = {
  // patternPlayerIds の人物の役職
  readonly assignment: Readonly<RoleAssignment>;
  // この組み合わせで成立する世界の数
  readonly worlds: number;
  // この組み合わせの中での各プレイヤーの各役職確率
  readonly roleProbabilities: Readonly<
    Record<string, Readonly<Record<Role, number>>>
  >;
};

// プレイヤー視点
export type PerspectiveOption = {
  id: string; // "objective" (全体) または playerId
  name: string;
  role?: Role | undefined; // その視点での自身の役職（指定時）
};

// エクスポート / インポート用セッションデータ
export type SessionData = {
  version: number;
  exportedAt: string;
  settings: GameSettings;
  events: ReadonlyArray<GameEvent>;
  currentDay: number;
  perspective: PerspectiveOption;
  myRole?: Role | undefined;
  perspectiveRoles?: Record<string, Role> | undefined;
  playerStatuses?: Record<string, PlayerStatus> | undefined;
  gnosiaComrades?: ReadonlyArray<string> | undefined;
};
