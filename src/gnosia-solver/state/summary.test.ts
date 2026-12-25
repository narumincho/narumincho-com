import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_SESSIONS } from "../data/sampleSessions.ts";
import { GnosiaSolver } from "../solver/solver.ts";
import type { GameEvent, NewGameEvent } from "../types.ts";
import {
  EMPTY_SESSION,
  readSessionData,
  recalculateDays,
  type Session,
  solverOptionsOf,
  statusesOf,
} from "./session.ts";
import { findBreakingIndex, summarize } from "./summary.ts";

const summaryOf = (session: Session) =>
  summarize(
    session.settings.players,
    statusesOf(session, session.events),
    new GnosiaSolver(session.settings, session.events)
      .solve(solverOptionsOf(session)),
    session.perspective.id,
  );

const withEvents = (
  session: Session,
  events: ReadonlyArray<NewGameEvent>,
): Session => ({
  ...session,
  events: recalculateDays(
    events.map((ev, i) => ({ ...ev, id: `e${i}`, day: 1 }) as GameEvent),
  ),
});

test("何も記録していないときは、怪しい人も決まった人もいない", () => {
  const summary = summaryOf(EMPTY_SESSION);
  assert.equal(summary.alive, EMPTY_SESSION.settings.players.length);
  assert.deepEqual(
    [summary.gnosia, summary.enemies, summary.humans, summary.suspects],
    [[], [], [], []],
  );
});

test("サンプルの、決まった人と怪しい人が、重ならず生存者だけに出る", () => {
  for (const sample of SAMPLE_SESSIONS) {
    const result = readSessionData(sample.data);
    assert.ok(result.ok);
    const { session } = result;
    const summary = summaryOf(session);
    const statuses = statusesOf(session, session.events);
    const determined = [
      ...summary.gnosia,
      ...summary.enemies.map((e) => e.player),
      ...summary.humans.map((h) => h.player),
    ].map((p) => p.id);
    assert.equal(new Set(determined).size, determined.length);
    assert.ok(!determined.includes(session.perspective.id));
    for (const suspect of summary.suspects) {
      assert.ok(!determined.includes(suspect.id));
      assert.equal(statuses[suspect.id], "ALIVE");
    }
  }
});

test("成り立つ配役がなくなった、きっかけの記録を見つける", () => {
  const { settings } = EMPTY_SESSION;
  // 主人公が本物のエンジニアなら、ほかの人のエンジニアCOは敵。調査の結果は変わらない
  const session = withEvents(EMPTY_SESSION, [
    { type: "CO", playerId: "player", claimedRole: "ENGINEER" },
    {
      type: "INVESTIGATION",
      investigatorId: "player",
      targetId: "setsu",
      result: "HUMAN",
    },
    {
      type: "INVESTIGATION",
      investigatorId: "player",
      targetId: "setsu",
      result: "GNOSIA",
    },
    { type: "VOTE", frozenPlayerId: "setsu" },
  ]);
  const options = {
    perspectivePlayerId: "player",
    perspectiveRole: "ENGINEER",
  } as const;
  assert.equal(findBreakingIndex(settings, session.events, options), 2);
});

test("記録がなくても成り立たないときは -1", () => {
  const { settings } = EMPTY_SESSION;
  const broken = {
    ...settings,
    roles: { ...settings.roles, hasBug: false },
  };
  assert.equal(
    findBreakingIndex(broken, [], {
      perspectivePlayerId: "player",
      perspectiveRole: "BUG",
    }),
    -1,
  );
});
