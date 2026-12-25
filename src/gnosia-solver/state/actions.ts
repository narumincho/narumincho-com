import type {
  ClaimedRole,
  EventType,
  GameEvent,
  GameSettings,
  PlayerStatus,
  Role,
} from "../types.ts";
import { endsNight } from "./session.ts";

/** 入力する画面を開くときに、先に決めておくこと */
export type AddOptions = {
  readonly type: EventType;
  readonly playerId?: string | undefined;
  readonly claimedRole?: ClaimedRole | undefined;
  readonly witnessId?: string | undefined;
};

export type AddAction = {
  readonly key: string;
  readonly label: string;
  readonly hint: string;
  readonly tone: Tone;
  readonly options: AddOptions;
  /** 入力できない理由。undefined なら入力できる */
  readonly disabledReason?: string | undefined;
};

/** ボタンと記録の印の色分け。役職の色か、出来事の種類 */
export type Tone = Role | "LIE" | "VOTE" | "NIGHT";

type Player = { readonly id: string; readonly name: string };

export type AddContext = {
  readonly settings: GameSettings;
  readonly events: ReadonlyArray<GameEvent>;
  readonly currentDay: number;
  readonly statuses: Readonly<Record<string, PlayerStatus>>;
  readonly claimedRoles: Readonly<Record<string, ReadonlyArray<ClaimedRole>>>;
  readonly myRole: Role | undefined;
};

/** ゲームのどの場面まで記録したか */
export type Phase = "first-day" | "morning" | "day" | "night";

export function phaseOf(events: ReadonlyArray<GameEvent>): Phase {
  const last = events.at(-1);
  if (!last) return "first-day";
  if (endsNight(last)) return "morning";
  // 投票のあとは、だれが消えたかを入れるまで夜。夜に聞いた嘘などを入れても変わらない
  const today = events.slice(events.findLastIndex(endsNight) + 1);
  const isNight = today.some((ev) =>
    ev.type === "VOTE" || ev.type === "GNOSIA_ATTACK" ||
    ev.type === "GUARDIAN_GUARD"
  );
  if (isNight) return "night";
  return today.length === events.length ? "first-day" : "day";
}

export function phaseLabel(phase: Phase, day: number): string {
  switch (phase) {
    case "first-day":
      return "1日目の議論";
    case "morning":
      return `${day}日目の朝`;
    case "day":
      return `${day}日目の議論`;
    case "night":
      return `${day}日目の夜`;
  }
}

/** 生きていて、その役職を名乗っている人 (主人公は、名乗っていなくても本当の役職なら入れる) */
export function reportersOf(
  role: "ENGINEER" | "DOCTOR",
  { settings, statuses, claimedRoles, myRole }: AddContext,
): ReadonlyArray<Player> {
  return settings.players.filter((p) =>
    (statuses[p.id] ?? "ALIVE") === "ALIVE" &&
    ((claimedRoles[p.id] ?? []).includes(role) ||
      (p.id === "player" && myRole === role))
  );
}

/** 2日目からの朝に、まだ結果を聞いていないエンジニアとドクター */
export function pendingReports(context: AddContext): {
  readonly engineers: ReadonlyArray<Player>;
  readonly doctors: ReadonlyArray<Player>;
  /** ドクターが調べる、最後に冷凍された人 */
  readonly lastFrozen: Player | undefined;
} {
  const { events, currentDay, settings } = context;
  const phase = phaseOf(events);
  if (currentDay < 2 || phase === "night") {
    return { engineers: [], doctors: [], lastFrozen: undefined };
  }
  const today = events.filter((ev) => ev.day === currentDay);
  const lastVote = events.findLast((ev) => ev.type === "VOTE");
  return {
    engineers: reportersOf("ENGINEER", context).filter((p) =>
      !today.some((ev) =>
        ev.type === "INVESTIGATION" && ev.investigatorId === p.id
      )
    ),
    doctors: reportersOf("DOCTOR", context).filter((p) =>
      !today.some((ev) => ev.type === "DOCTOR_REPORT" && ev.reporterId === p.id)
    ),
    lastFrozen: lastVote?.type === "VOTE"
      ? settings.players.find((p) => p.id === lastVote.frozenPlayerId)
      : undefined,
  };
}

/** 入力できることの一覧 */
export function addActionsOf(context: AddContext): ReadonlyArray<AddAction> {
  const { settings: { roles, players }, statuses } = context;
  const absent = (name: string) => `この設定に${name}はいません`;
  const hasPlayer = players.some((p) => p.id === "player");
  return [
    {
      key: "engineer-co",
      label: "エンジニアCO",
      hint: "エンジニアだと名乗り出た",
      tone: "ENGINEER",
      options: { type: "CO", claimedRole: "ENGINEER" },
      disabledReason: roles.hasEngineer ? undefined : absent("エンジニア"),
    },
    {
      key: "doctor-co",
      label: "ドクターCO",
      hint: "ドクターだと名乗り出た",
      tone: "DOCTOR",
      options: { type: "CO", claimedRole: "DOCTOR" },
      disabledReason: roles.hasDoctor ? undefined : absent("ドクター"),
    },
    {
      key: "guard-duty-co",
      label: "留守番CO",
      hint: "2人で留守番だと名乗り出た",
      tone: "GUARD_DUTY",
      options: { type: "CO", claimedRole: "GUARD_DUTY" },
      disabledReason: roles.hasGuardDuty ? undefined : absent("留守番"),
    },
    {
      key: "investigation",
      label: "エンジニアの調査",
      hint: "人間かグノーシアかの報告",
      tone: "ENGINEER",
      options: { type: "INVESTIGATION" },
      disabledReason: reportersOf("ENGINEER", context).length > 0
        ? undefined
        : "生きているエンジニアCOがいません",
    },
    {
      key: "doctor-report",
      label: "ドクターの報告",
      hint: "冷凍された人の診察の結果",
      tone: "DOCTOR",
      options: { type: "DOCTOR_REPORT" },
      disabledReason: reportersOf("DOCTOR", context).length === 0
        ? "生きているドクターCOがいません"
        : Object.values(statuses).includes("FROZEN")
        ? undefined
        : "まだだれも冷凍されていません",
    },
    {
      key: "lie",
      label: "嘘に気づいた",
      hint: "主人公が直感で見抜いた",
      tone: "LIE",
      options: { type: "DEFINITE_LIE", witnessId: "player" },
      disabledReason: hasPlayer ? undefined : "この設定に主人公はいません",
    },
    {
      key: "share-lie",
      label: "嘘の共有",
      hint: "ほかの人が嘘を教えてくれた",
      tone: "LIE",
      options: {
        type: "DEFINITE_LIE",
        witnessId: players.find((p) => p.id !== "player")?.id ?? "",
      },
    },
    {
      key: "vote",
      label: "投票の結果",
      hint: "コールドスリープになった人",
      tone: "VOTE",
      options: { type: "VOTE" },
    },
    {
      key: "disappearance",
      label: "夜の消滅",
      hint: "消えた人。だれも消えない夜も",
      tone: "NIGHT",
      options: { type: "DISAPPEARANCE" },
    },
    {
      key: "gnosia-attack",
      label: "グノーシアの襲撃",
      hint: "襲った人。仲間の目でだけ使う",
      tone: "GNOSIA",
      options: { type: "GNOSIA_ATTACK" },
    },
    {
      key: "guard",
      label: "守護天使の護衛",
      hint: "守った人。本人の目でだけ使う",
      tone: "GUARDIAN_ANGEL",
      options: { type: "GUARDIAN_GUARD" },
      disabledReason: roles.hasGuardianAngel ? undefined : absent("守護天使"),
    },
  ];
}

/** 場面に合わせて、次に入力しそうなもの。先頭がいちばんありそうなもの */
export function recommendedKeys(
  phase: Phase,
  myRole: Role | undefined,
): ReadonlyArray<string> {
  switch (phase) {
    case "night":
      return [
        ...(myRole === "GNOSIA" ? ["gnosia-attack"] : []),
        ...(myRole === "GUARDIAN_ANGEL" ? ["guard"] : []),
        "disappearance",
      ];
    case "first-day":
      return ["engineer-co", "doctor-co", "lie", "vote"];
    case "morning":
    case "day":
      return ["vote", "lie", "share-lie"];
  }
}
