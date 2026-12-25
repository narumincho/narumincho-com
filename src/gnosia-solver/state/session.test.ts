import assert from "node:assert/strict";
import { test } from "node:test";
import type { GameEvent, NewGameEvent } from "../types.ts";
import {
  currentDayOf,
  EMPTY_SESSION,
  eventsLostBy,
  readSessionData,
  recalculateDays,
  type Session,
  solverOptionsOf,
  statusesOf,
  toSessionData,
  withSettings,
} from "./session.ts";

const eventsOf = (
  ...events: ReadonlyArray<NewGameEvent>
): ReadonlyArray<GameEvent> =>
  recalculateDays(
    events.map((ev, i) => ({ ...ev, id: `e${i}`, day: 1 }) as GameEvent),
  );

const EVENTS = eventsOf(
  { type: "CO", playerId: "setsu", claimedRole: "ENGINEER" },
  { type: "VOTE", frozenPlayerId: "raqio" },
  { type: "DISAPPEARANCE", disappearedPlayerIds: ["gina"] },
  {
    type: "INVESTIGATION",
    investigatorId: "setsu",
    targetId: "sq",
    result: "HUMAN",
  },
);

const SESSION: Session = {
  ...EMPTY_SESSION,
  events: EVENTS,
  perspective: { id: "gina", name: "ジナ" },
  gnosiaComrades: ["gina", "sq"],
};

test("記録の並びから、日付と状態が決まる", () => {
  assert.deepEqual(EVENTS.map((ev) => ev.day), [1, 1, 1, 2]);
  assert.equal(currentDayOf(EVENTS), 2);
  assert.equal(currentDayOf(EVENTS.slice(0, 3)), 2);

  const statuses = statusesOf(SESSION, EVENTS.slice(0, 2));
  assert.equal(statuses["raqio"], "FROZEN");
  assert.equal(statuses["gina"], "ALIVE");
});

test("参加しなくなった人が出てくる記録・視点・仲間を外す", () => {
  const settings = {
    ...SESSION.settings,
    players: SESSION.settings.players.filter((p) => p.id !== "gina"),
  };
  const lost = eventsLostBy(EVENTS, new Set(settings.players.map((p) => p.id)));
  assert.deepEqual(lost.map((ev) => ev.id), ["e2"]);

  const next = withSettings(SESSION, settings);
  assert.deepEqual(next.events.map((ev) => ev.id), ["e0", "e1", "e3"]);
  // 夜の記録が消えたので、日付も詰まる
  assert.deepEqual(next.events.map((ev) => ev.day), [1, 1, 1]);
  assert.equal(next.perspective.id, "objective");
  assert.deepEqual(next.gnosiaComrades, ["sq"]);
});

test("グノーシアの仲間の目では、残りの仲間を知っているとして考える", () => {
  const options = solverOptionsOf({
    ...SESSION,
    myRole: "GNOSIA",
    perspective: { id: "sq", name: "SQ" },
  });
  assert.equal(options.perspectiveRole, "GNOSIA");
  assert.deepEqual(options.gnosiaComrades, ["player", "gina"]);
});

test("保存した内容を読むと、元の内容に戻る", () => {
  const session: Session = {
    ...SESSION,
    myRole: "ENGINEER",
    perspectiveRoles: { gina: "BUG" },
  };
  const data: unknown = JSON.parse(JSON.stringify(toSessionData(session)));
  const result = readSessionData(data);
  assert.ok(result.ok);
  assert.deepEqual(result.session, session);
});

test("保存したデータではないものは、理由を付けて断る", () => {
  for (const data of [null, "text", {}, { settings: {} }]) {
    const result = readSessionData(data);
    assert.ok(!result.ok);
    assert.ok(result.error.length > 0);
  }
});
