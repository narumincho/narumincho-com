import {
  type ClaimedRole,
  type EventType,
  type GameEvent,
  type GameSettings,
  type PlayerStatus,
  type Role,
  ROLE_DEFINITIONS,
} from "../types.ts";
import { claimLabel } from "../utils/labels.ts";
import { endsNight } from "./session.ts";
import { t } from "../i18n.ts";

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
      return t("1日目の議論", "Day 1, discussion", "Tago 1, diskuto");
    case "morning":
      return t(`${day}日目の朝`, `Day ${day}, morning`, `Tago ${day}, mateno`);
    case "day":
      return t(
        `${day}日目の議論`,
        `Day ${day}, discussion`,
        `Tago ${day}, diskuto`,
      );
    case "night":
      return t(`${day}日目の夜`, `Day ${day}, night`, `Tago ${day}, nokto`);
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
  const absent = (role: Role) => {
    const { name } = ROLE_DEFINITIONS[role];
    return t(
      `この設定に${name}はいません`,
      `No ${name} in these settings`,
      `Neniu ${name} en ĉi tiuj agordoj`,
    );
  };
  const hasPlayer = players.some((p) => p.id === "player");
  return [
    {
      key: "engineer-co",
      label: claimLabel("ENGINEER"),
      hint: t(
        "エンジニアだと名乗り出た",
        "Claimed to be the Engineer",
        "Deklaris sin Inĝeniero",
      ),
      tone: "ENGINEER",
      options: { type: "CO", claimedRole: "ENGINEER" },
      disabledReason: roles.hasEngineer ? undefined : absent("ENGINEER"),
    },
    {
      key: "doctor-co",
      label: claimLabel("DOCTOR"),
      hint: t(
        "ドクターだと名乗り出た",
        "Claimed to be the Doctor",
        "Deklaris sin Doktoro",
      ),
      tone: "DOCTOR",
      options: { type: "CO", claimedRole: "DOCTOR" },
      disabledReason: roles.hasDoctor ? undefined : absent("DOCTOR"),
    },
    {
      key: "guard-duty-co",
      label: claimLabel("GUARD_DUTY"),
      hint: t(
        "2人で留守番だと名乗り出た",
        "Two people claimed Guard Duty",
        "Du personoj deklaris sin Deĵorantoj",
      ),
      tone: "GUARD_DUTY",
      options: { type: "CO", claimedRole: "GUARD_DUTY" },
      disabledReason: roles.hasGuardDuty ? undefined : absent("GUARD_DUTY"),
    },
    {
      key: "investigation",
      label: t(
        "エンジニアの調査",
        "Engineer’s investigation",
        "Esploro de Inĝeniero",
      ),
      hint: t(
        "人間かグノーシアかの報告",
        "A report of human or Gnosia",
        "Raporto pri homo aŭ Gnosia",
      ),
      tone: "ENGINEER",
      options: { type: "INVESTIGATION" },
      disabledReason: reportersOf("ENGINEER", context).length > 0
        ? undefined
        : t(
          "生きているエンジニアCOがいません",
          "No one alive has claimed Engineer",
          "Neniu vivanto deklaris sin Inĝeniero",
        ),
    },
    {
      key: "doctor-report",
      label: t("ドクターの報告", "Doctor’s report", "Raporto de Doktoro"),
      hint: t(
        "冷凍された人の診察の結果",
        "Result of examining someone in cold sleep",
        "Rezulto de ekzameno de frostigito",
      ),
      tone: "DOCTOR",
      options: { type: "DOCTOR_REPORT" },
      disabledReason: reportersOf("DOCTOR", context).length === 0
        ? t(
          "生きているドクターCOがいません",
          "No one alive has claimed Doctor",
          "Neniu vivanto deklaris sin Doktoro",
        )
        : Object.values(statuses).includes("FROZEN")
        ? undefined
        : t(
          "まだだれも冷凍されていません",
          "No one is in cold sleep yet",
          "Ankoraŭ neniu estas frostigita",
        ),
    },
    {
      key: "lie",
      label: t("嘘に気づいた", "Noticed a lie", "Rimarkita mensogo"),
      hint: t(
        "主人公が直感で見抜いた",
        "The protagonist saw through it",
        "La ĉefrolulo intuicie rimarkis ĝin",
      ),
      tone: "LIE",
      options: { type: "DEFINITE_LIE", witnessId: "player" },
      disabledReason: hasPlayer ? undefined : t(
        "この設定に主人公はいません",
        "The protagonist is not in these settings",
        "La ĉefrolulo ne estas en ĉi tiuj agordoj",
      ),
    },
    {
      key: "share-lie",
      label: t("嘘の共有", "Shared lie", "Dividita mensogo"),
      hint: t(
        "ほかの人が嘘を教えてくれた",
        "Someone told you about a lie",
        "Iu rakontis pri mensogo",
      ),
      tone: "LIE",
      options: {
        type: "DEFINITE_LIE",
        witnessId: players.find((p) => p.id !== "player")?.id ?? "",
      },
    },
    {
      key: "vote",
      label: t("投票の結果", "Vote result", "Rezulto de voĉdono"),
      hint: t(
        "コールドスリープになった人",
        "Who went into cold sleep",
        "Kiu estis frostigita",
      ),
      tone: "VOTE",
      options: { type: "VOTE" },
    },
    {
      key: "disappearance",
      label: t("夜の消滅", "Night", "Nokto"),
      hint: t(
        "消えた人。だれも消えない夜も",
        "Who disappeared, or that no one did",
        "Kiu malaperis, aŭ ke neniu malaperis",
      ),
      tone: "NIGHT",
      options: { type: "DISAPPEARANCE" },
    },
    {
      key: "gnosia-attack",
      label: t("グノーシアの襲撃", "Gnosia attack", "Atako de Gnosia"),
      hint: t(
        "襲った人。仲間の目でだけ使う",
        "Whom they attacked. Only for Gnosia’s eyes",
        "Kiun ili atakis. Nur por la okuloj de Gnosia",
      ),
      tone: "GNOSIA",
      options: { type: "GNOSIA_ATTACK" },
    },
    {
      key: "guard",
      label: t(
        "守護天使の護衛",
        "Guardian Angel’s protection",
        "Protekto de Gardanĝelo",
      ),
      hint: t(
        "守った人。本人の目でだけ使う",
        "Whom they protected. Only for their eyes",
        "Kiun ĝi protektis. Nur por ĝiaj okuloj",
      ),
      tone: "GUARDIAN_ANGEL",
      options: { type: "GUARDIAN_GUARD" },
      disabledReason: roles.hasGuardianAngel
        ? undefined
        : absent("GUARDIAN_ANGEL"),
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
