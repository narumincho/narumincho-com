import assert from "node:assert/strict";
import { test } from "node:test";
import type { GameEvent, NewGameEvent } from "../types.ts";
import {
  addActionsOf,
  type AddContext,
  pendingReports,
  phaseOf,
  recommendedKeys,
} from "./actions.ts";
import {
  claimedRolesOf,
  currentDayOf,
  EMPTY_SESSION,
  recalculateDays,
  statusesOf,
} from "./session.ts";

const contextOf = (
  ...events: ReadonlyArray<NewGameEvent>
): AddContext => {
  const withDays = recalculateDays(
    events.map((ev, i): GameEvent => ({ ...ev, id: `e${i}`, day: 1 })),
  );
  return {
    settings: EMPTY_SESSION.settings,
    events: withDays,
    currentDay: currentDayOf(withDays),
    statuses: statusesOf(EMPTY_SESSION, withDays),
    claimedRoles: claimedRolesOf(withDays),
    myRole: undefined,
  };
};

const ENGINEER_CO = {
  type: "CO",
  playerId: "setsu",
  claimedRole: "ENGINEER",
} as const;
const DOCTOR_CO = {
  type: "CO",
  playerId: "sq",
  claimedRole: "DOCTOR",
} as const;
const VOTE = { type: "VOTE", frozenPlayerId: "raqio" } as const;
const NIGHT = {
  type: "DISAPPEARANCE",
  disappearedPlayerIds: ["gina"],
} as const;
const INVESTIGATION = {
  type: "INVESTIGATION",
  investigatorId: "setsu",
  targetId: "stella",
  result: "HUMAN",
} as const;

test("記録した内容から、いまの場面が分かる", () => {
  const phase = (...events: ReadonlyArray<NewGameEvent>) =>
    phaseOf(contextOf(...events).events);
  assert.equal(phase(), "first-day");
  assert.equal(phase(ENGINEER_CO), "first-day");
  assert.equal(phase(ENGINEER_CO, VOTE), "night");
  assert.equal(phase(VOTE, ENGINEER_CO), "night");
  assert.equal(phase(VOTE, NIGHT), "morning");
  assert.equal(phase(VOTE, NIGHT, ENGINEER_CO), "day");
});

test("2日目からは、まだ聞いていない報告を挙げる", () => {
  const ids = (context: AddContext) => {
    const { engineers, doctors } = pendingReports(context);
    return [engineers.map((p) => p.id), doctors.map((p) => p.id)];
  };
  assert.deepEqual(ids(contextOf(ENGINEER_CO, DOCTOR_CO)), [[], []]);

  const morning = contextOf(ENGINEER_CO, DOCTOR_CO, VOTE, NIGHT);
  assert.deepEqual(ids(morning), [["setsu"], ["sq"]]);
  assert.equal(pendingReports(morning).lastFrozen?.id, "raqio");

  assert.deepEqual(
    ids(contextOf(ENGINEER_CO, DOCTOR_CO, VOTE, NIGHT, INVESTIGATION)),
    [[], ["sq"]],
  );
  // 冷凍された人は報告しない
  assert.deepEqual(
    ids(contextOf(
      ENGINEER_CO,
      { type: "VOTE", frozenPlayerId: "setsu" },
      NIGHT,
    )),
    [[], []],
  );
});

test("すすめる記録は、どの場面でも選べるものの中にある", () => {
  const keys: ReadonlySet<string> = new Set(
    addActionsOf(contextOf()).map((a) => a.key),
  );
  for (const phase of ["first-day", "morning", "day", "night"] as const) {
    for (const role of [undefined, "GNOSIA", "GUARDIAN_ANGEL"] as const) {
      for (const key of recommendedKeys(phase, role)) assert.ok(keys.has(key));
    }
  }
});
