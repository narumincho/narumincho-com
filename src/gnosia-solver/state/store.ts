import { useEffect, useMemo, useState } from "preact/hooks";
import type { GameEvent, GameSettings, NewGameEvent, Role } from "../types.ts";
import { GnosiaSolver } from "../solver/solver.ts";
import { commit, redo, startHistory, undo } from "./history.ts";
import {
  claimedRolesOf,
  currentDayOf,
  EMPTY_SESSION,
  loadStoredSession,
  OBJECTIVE,
  readSessionData,
  recalculateDays,
  saveStoredSession,
  type Session,
  solverOptionsOf,
  statusesOf,
  toSessionData,
  withSettings,
} from "./session.ts";
import { t } from "../i18n.ts";

export function useGameStore() {
  // 前に入力した内容を、はじめの値として読む
  // (表示したあとに読むと、空の状態で先に上書きしてしまう)
  const [history, setHistory] = useState(() =>
    startHistory(loadStoredSession() ?? EMPTY_SESSION)
  );
  const { session } = history;
  const { settings, events, perspective, gnosiaComrades } = session;

  /** 前の時点を見ているときの、最後に起きたことの番号 (null = いま, -1 = はじめ) */
  const [inspectedIndex, setInspectedIndex] = useState<number | null>(null);

  /** 元に戻せる変更 */
  const change = (label: string, update: (session: Session) => Session) => {
    setHistory((h) => commit(h, update(h.session), label));
    setInspectedIndex(null);
  };
  /** 見方だけの変更。元に戻す対象にしない */
  const look = (update: (session: Session) => Session) =>
    setHistory((h) => commit(h, update(h.session)));

  useEffect(() => saveStoredSession(session), [session]);

  const effectiveEvents = useMemo(
    () =>
      inspectedIndex === null ? events : events.slice(0, inspectedIndex + 1),
    [events, inspectedIndex],
  );
  const statuses = useMemo(
    () => statusesOf(session, effectiveEvents),
    [settings, session.playerStatuses, effectiveEvents],
  );
  const claimedRoles = useMemo(
    () => claimedRolesOf(effectiveEvents),
    [effectiveEvents],
  );
  const solverOptions = useMemo(
    () => solverOptionsOf(session),
    [perspective, session.myRole, session.perspectiveRoles, gnosiaComrades],
  );
  const solverResult = useMemo(
    () => new GnosiaSolver(settings, effectiveEvents).solve(solverOptions),
    [settings, effectiveEvents, solverOptions],
  );

  return {
    session,
    settings,
    events,
    effectiveEvents,
    currentDay: currentDayOf(events),
    statuses,
    claimedRoles,
    solverOptions,
    solverResult,

    inspectedIndex,
    /** 最後のイベントを選んだら、いまと同じなので、前の時点を見るのをやめる */
    inspect: (index: number | null) =>
      setInspectedIndex(
        index === null || index >= events.length - 1 ? null : index,
      ),

    changeSettings: (next: GameSettings) =>
      change(
        t(
          "ゲーム設定の変更",
          "change the game settings",
          "ŝanĝo de la agordoj",
        ),
        (s) => withSettings(s, next),
      ),
    addEvent: (event: NewGameEvent) =>
      change(t("記録の追加", "add an entry", "aldono de registraĵo"), (s) => ({
        ...s,
        events: recalculateDays([
          ...s.events,
          // 日付は recalculateDays が、並び順から決める
          { ...event, id: crypto.randomUUID(), day: 1 } as GameEvent,
        ]),
      })),
    updateEvent: (event: GameEvent) =>
      change(t("記録の変更", "edit an entry", "ŝanĝo de registraĵo"), (s) => ({
        ...s,
        events: recalculateDays(
          s.events.map((e) => e.id === event.id ? event : e),
        ),
      })),
    removeEvent: (id: string) =>
      change(
        t("記録の削除", "delete an entry", "forigo de registraĵo"),
        (s) => ({
          ...s,
          events: recalculateDays(s.events.filter((e) => e.id !== id)),
        }),
      ),
    /** from 番目を to 番目へ動かす */
    moveEvent: (from: number, to: number) =>
      change(t("並べ替え", "reorder", "reordigo"), (s) => {
        const moved = s.events[from];
        if (!moved || from === to || to < 0 || to >= s.events.length) return s;
        const rest = s.events.filter((_, i) => i !== from);
        return {
          ...s,
          events: recalculateDays(rest.toSpliced(to, 0, moved)),
        };
      }),
    /** 設定だけを残して、次のゲームを始める */
    reset: () =>
      change(
        t("リセット", "reset", "rekomenco"),
        (s) => ({ ...EMPTY_SESSION, settings: s.settings }),
      ),
    exportSession: () => toSessionData(session),
    /** 読めなかったときは、理由を返す */
    importSession: (data: unknown): string | undefined => {
      const result = readSessionData(data);
      if (!result.ok) return result.error;
      change(t("読み込み", "load", "ŝargo"), () => result.session);
      return undefined;
    },

    undoLabel: history.past.at(-1)?.label,
    redoLabel: history.future[0]?.label,
    undo: () => {
      setHistory(undo);
      setInspectedIndex(null);
    },
    redo: () => {
      setHistory(redo);
      setInspectedIndex(null);
    },

    /** 見る人を変える。前に選んだその人の役職を思い出す */
    lookAs: (id: string) =>
      look((s) => {
        if (id === "objective") return { ...s, perspective: OBJECTIVE };
        const isComrade = s.myRole === "GNOSIA" &&
          s.gnosiaComrades.includes(id);
        return {
          ...s,
          perspective: {
            id,
            name: s.settings.players.find((p) => p.id === id)?.name ?? id,
            role: s.perspectiveRoles[id] ??
              (id === "player" ? s.myRole : isComrade ? "GNOSIA" : undefined),
          },
        };
      }),
    /** いま見ている人の役職を決める */
    assumeRole: (role: Role | undefined) =>
      look((s) => {
        const { id } = s.perspective;
        if (id === "objective") return s;
        const { [id]: _, ...others } = s.perspectiveRoles;
        return {
          ...s,
          perspective: { ...s.perspective, role },
          perspectiveRoles: role ? { ...others, [id]: role } : others,
          myRole: id === "player" ? role : s.myRole,
        };
      }),
    toggleComrade: (id: string) =>
      look((s) => {
        const list = s.gnosiaComrades;
        if (list.includes(id)) {
          return { ...s, gnosiaComrades: list.filter((x) => x !== id) };
        }
        return list.length < s.settings.roles.gnosiaCount - 1
          ? { ...s, gnosiaComrades: [...list, id] }
          : s;
      }),
  };
}

export type GameStore = ReturnType<typeof useGameStore>;
