import type { Session } from "./session.ts";

/** 1 回の操作で変わったところだけの、変える前と変えた後 */
type Step = {
  readonly label: string;
  readonly before: Partial<Session>;
  readonly after: Partial<Session>;
};

/** 入力した内容と、元に戻す・やり直すための操作の記録 */
export type History = {
  readonly session: Session;
  readonly past: ReadonlyArray<Step>;
  readonly future: ReadonlyArray<Step>;
};

/** 戻せる回数 */
const LIMIT = 200;

export function startHistory(session: Session): History {
  return { session, past: [], future: [] };
}

/** session のうち、other と違うところだけ */
function changedFrom(other: Session, session: Session): Partial<Session> {
  const values: ReadonlyMap<string, unknown> = new Map(Object.entries(other));
  return Object.fromEntries(
    Object.entries(session).filter(([key, value]) => value !== values.get(key)),
  );
}

/**
 * 内容を変える。label を付けた操作だけが、元に戻す対象になる。
 * 見る人の切り替えのような操作は label を付けずに変え、そのあとに元に戻しても、そのまま残る
 */
export function commit(
  history: History,
  next: Session,
  label?: string,
): History {
  const after = changedFrom(history.session, next);
  if (Object.keys(after).length === 0) return history;
  if (label === undefined) return { ...history, session: next };
  const step: Step = {
    label,
    before: changedFrom(next, history.session),
    after,
  };
  return {
    session: next,
    past: [...history.past, step].slice(-LIMIT),
    future: [],
  };
}

export function undo(history: History): History {
  const step = history.past.at(-1);
  if (!step) return history;
  return {
    session: { ...history.session, ...step.before },
    past: history.past.slice(0, -1),
    future: [step, ...history.future],
  };
}

export function redo(history: History): History {
  const [step, ...future] = history.future;
  if (!step) return history;
  return {
    session: { ...history.session, ...step.after },
    past: [...history.past, step],
    future,
  };
}
