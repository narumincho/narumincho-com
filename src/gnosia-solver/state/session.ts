import {
  type ClaimedRole,
  DEFAULT_CHARACTERS,
  type GameEvent,
  type GameSettings,
  localizedName,
  normalizeEvents,
  type PerspectiveOption,
  type PlayerStatus,
  type Role,
  type SessionData,
} from "../types.ts";
import type { SolverOptions } from "../solver/solver.ts";
import { t } from "../i18n.ts";

export const DEFAULT_SETTINGS: GameSettings = {
  players: DEFAULT_CHARACTERS.map((c) => ({ id: c.id, name: c.name })),
  roles: {
    gnosiaCount: 3,
    hasEngineer: true,
    hasDoctor: true,
    hasGuardianAngel: true,
    hasGuardDuty: true,
    hasACFollower: true,
    hasBug: true,
  },
  allowHiddenRoles: false,
};

/** だれの目でもない、記録だけから考える見方 */
export const OBJECTIVE: PerspectiveOption = {
  id: "objective",
  name: t(
    "全体 (客観神視点)",
    "Everyone (objective view)",
    "Ĉiuj (objektiva vido)",
  ),
};

/** 入力した内容。保存・読み込み・元に戻すの単位 */
export type Session = {
  readonly settings: GameSettings;
  readonly events: ReadonlyArray<GameEvent>;
  readonly perspective: PerspectiveOption;
  readonly myRole: Role | undefined;
  readonly perspectiveRoles: Readonly<Record<string, Role>>;
  readonly playerStatuses: Readonly<Record<string, PlayerStatus>>;
  readonly gnosiaComrades: ReadonlyArray<string>;
};

export const EMPTY_SESSION: Session = {
  settings: DEFAULT_SETTINGS,
  events: [],
  perspective: OBJECTIVE,
  myRole: undefined,
  perspectiveRoles: {},
  playerStatuses: {},
  gnosiaComrades: [],
};

/** 夜が明けて、次の日に進むイベントか */
export function endsNight(event: GameEvent): boolean {
  return event.type === "DISAPPEARANCE" || event.type === "ATTACK" ||
    event.type === "NO_ATTACK" || event.type === "DAY_CHANGE";
}

// イベントの並び順から各イベントの発生日 (day) を自動計算する
export function recalculateDays(
  events: ReadonlyArray<GameEvent>,
): ReadonlyArray<GameEvent> {
  let day = 1;
  let hasVote = false;

  return events.map((ev) => {
    if (ev.type === "VOTE" && hasVote) {
      day += 1;
      hasVote = false;
    }

    const assigned: GameEvent = { ...ev, day };

    if (ev.type === "VOTE") {
      hasVote = true;
    } else if (endsNight(ev)) {
      day += 1;
      hasVote = false;
    }

    return assigned;
  });
}

/** 記録がここまで進んだときの日付 */
export function currentDayOf(events: ReadonlyArray<GameEvent>): number {
  const last = events.at(-1);
  if (!last) return 1;
  return endsNight(last) ? last.day + 1 : last.day;
}

/** 記録がここまで進んだときの、それぞれの人の状態 */
export function statusesOf(
  session: Session,
  events: ReadonlyArray<GameEvent>,
): Readonly<Record<string, PlayerStatus>> {
  const statuses: Record<string, PlayerStatus> = {};
  for (const p of session.settings.players) {
    statuses[p.id] = session.playerStatuses[p.id] ?? "ALIVE";
  }
  for (const ev of events) {
    if (ev.type === "VOTE") {
      statuses[ev.frozenPlayerId] = "FROZEN";
    } else if (ev.type === "DISAPPEARANCE") {
      for (const id of ev.disappearedPlayerIds) statuses[id] = "ATTACKED";
    } else if (ev.type === "ATTACK") {
      statuses[ev.attackedPlayerId] = "ATTACKED";
    }
  }
  return statuses;
}

/** だれが何の役職を名乗ったか */
export function claimedRolesOf(
  events: ReadonlyArray<GameEvent>,
): Readonly<Record<string, ReadonlyArray<ClaimedRole>>> {
  const map: Record<string, ReadonlyArray<ClaimedRole>> = {};
  for (const ev of events) {
    if (ev.type !== "CO") continue;
    for (const id of [ev.playerId, ev.partnerPlayerId]) {
      if (!id) continue;
      const roles = map[id] ?? [];
      if (!roles.includes(ev.claimedRole)) map[id] = [...roles, ev.claimedRole];
    }
  }
  return map;
}

/** ソルバーに渡す、だれの目で考えるかの設定 */
export function solverOptionsOf(session: Session): SolverOptions {
  const { perspective, myRole, perspectiveRoles, gnosiaComrades } = session;
  const isPlayerGnosia = myRole === "GNOSIA" ||
    perspectiveRoles["player"] === "GNOSIA";
  const team: ReadonlyArray<string> = isPlayerGnosia
    ? ["player", ...gnosiaComrades]
    : [];
  const isInTeam = perspective.id !== "objective" &&
    team.includes(perspective.id);

  return {
    perspectivePlayerId: perspective.id === "objective"
      ? undefined
      : perspective.id,
    // グノーシアの仲間の目で見るときは、役職を選んでいなくてもグノーシアとして考える
    perspectiveRole: perspective.role || (isInTeam ? "GNOSIA" : undefined),
    // 仲間は、その人から見た、自分以外のグノーシア全員
    gnosiaComrades: isInTeam
      ? team.filter((id) => id !== perspective.id)
      : undefined,
  };
}

/** イベントに出てくる人 */
export function eventPlayerIds(event: GameEvent): ReadonlyArray<string> {
  switch (event.type) {
    case "CO":
      return [
        event.playerId,
        ...(event.partnerPlayerId ? [event.partnerPlayerId] : []),
      ];
    case "INVESTIGATION":
      return [event.investigatorId, event.targetId];
    case "DOCTOR_REPORT":
      return [event.reporterId, event.targetId];
    case "DEFINITE_LIE":
      // 「自分が気づいた」は、主人公がいない設定でも使えるので数えない
      return event.witnessId && event.witnessId !== "player"
        ? [event.witnessId, event.targetId]
        : [event.targetId];
    case "VOTE":
      return [event.frozenPlayerId];
    case "DISAPPEARANCE":
      return [
        ...event.disappearedPlayerIds,
        ...(event.guardedPlayerId ? [event.guardedPlayerId] : []),
      ];
    case "GNOSIA_ATTACK":
      return [event.attackerId ?? "player", event.targetId];
    case "GUARDIAN_GUARD":
      return [event.guarderId ?? "player", event.targetId];
    case "ATTACK":
      return [event.attackedPlayerId];
    case "NO_ATTACK":
      return event.guardedPlayerId ? [event.guardedPlayerId] : [];
    case "DAY_CHANGE":
      return [];
  }
}

/** この人たちだけが参加するとき、参加しない人が出てくるので消えるイベント */
export function eventsLostBy(
  events: ReadonlyArray<GameEvent>,
  playerIds: ReadonlySet<string>,
): ReadonlyArray<GameEvent> {
  return events.filter((ev) =>
    eventPlayerIds(ev).some((id) => !playerIds.has(id))
  );
}

/** 参加者と役職を変える。参加しなくなった人が出てくる記録と視点は外す */
export function withSettings(
  session: Session,
  settings: GameSettings,
): Session {
  const ids: ReadonlySet<string> = new Set(settings.players.map((p) => p.id));
  const lost: ReadonlySet<GameEvent> = new Set(
    eventsLostBy(session.events, ids),
  );
  return {
    ...session,
    settings,
    events: lost.size === 0
      ? session.events
      : recalculateDays(session.events.filter((ev) => !lost.has(ev))),
    perspective: session.perspective.id === "objective" ||
        ids.has(session.perspective.id)
      ? session.perspective
      : OBJECTIVE,
    gnosiaComrades: session.gnosiaComrades.every((id) => ids.has(id))
      ? session.gnosiaComrades
      : session.gnosiaComrades.filter((id) => ids.has(id)),
  };
}

export type ReadResult =
  | { readonly ok: true; readonly session: Session }
  | { readonly ok: false; readonly error: string };

/** 保存したファイルなどの中身を読む */
export function readSessionData(data: unknown): ReadResult {
  if (!data || typeof data !== "object") {
    return {
      ok: false,
      error: t(
        "このツールで保存したデータではありません。",
        "This is not data saved with this tool.",
        "Ĉi tio ne estas datumoj konservitaj per ĉi tiu ilo.",
      ),
    };
  }
  const saved: Partial<SessionData> = data;
  if (
    !saved.settings || !Array.isArray(saved.settings.players) ||
    !saved.settings.roles
  ) {
    return {
      ok: false,
      error: t(
        "ゲーム設定 (settings) が正しく入っていません。",
        "The game settings (settings) are missing or broken.",
        "La agordoj de la ludo (settings) mankas aŭ estas difektitaj.",
      ),
    };
  }
  if (!Array.isArray(saved.events)) {
    return {
      ok: false,
      error: t(
        "記録 (events) が正しく入っていません。",
        "The record (events) is missing or broken.",
        "La registro (events) mankas aŭ estas difektita.",
      ),
    };
  }
  return {
    ok: true,
    session: {
      settings: {
        ...saved.settings,
        players: saved.settings.players.map((p) => ({
          ...p,
          name: localizedName(p),
        })),
      },
      events: recalculateDays(normalizeEvents(saved.events)),
      perspective: typeof saved.perspective?.id === "string"
        ? saved.perspective
        : OBJECTIVE,
      myRole: saved.myRole,
      perspectiveRoles: saved.perspectiveRoles ?? {},
      playerStatuses: saved.playerStatuses ?? {},
      gnosiaComrades: Array.isArray(saved.gnosiaComrades)
        ? saved.gnosiaComrades
        : [],
    },
  };
}

/** ファイルなどに保存する形にする */
export function toSessionData(session: Session): SessionData {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: session.settings,
    events: session.events,
    currentDay: currentDayOf(session.events),
    perspective: session.perspective,
    myRole: session.myRole,
    perspectiveRoles: session.perspectiveRoles,
    playerStatuses: session.playerStatuses,
    gnosiaComrades: session.gnosiaComrades,
  };
}

/** 入力した内容を自動で保存する localStorage のキー */
export const STORAGE_KEY = "gnosia-solver:session";

/** 自動で保存した内容を読む。無い・壊れている・保存領域が使えないときは undefined */
export function loadStoredSession(): Session | undefined {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const result = readSessionData(JSON.parse(raw));
    return result.ok ? result.session : undefined;
  } catch {
    return undefined;
  }
}

export function saveStoredSession(session: Session): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify(toSessionData(session)),
    );
  } catch {
    // 保存領域が使えない (プライベートモード・容量超過など) ときは保存しない
  }
}
