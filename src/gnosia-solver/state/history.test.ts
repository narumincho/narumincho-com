import assert from "node:assert/strict";
import { test } from "node:test";
import { commit, redo, startHistory, undo } from "./history.ts";
import { EMPTY_SESSION } from "./session.ts";

const CO = {
  id: "co",
  day: 1,
  type: "CO",
  playerId: "setsu",
  claimedRole: "ENGINEER",
} as const;

test("元に戻す・やり直す", () => {
  const start = startHistory(EMPTY_SESSION);
  const added = commit(start, { ...EMPTY_SESSION, events: [CO] }, "追加");
  assert.equal(added.past.at(-1)?.label, "追加");

  const undone = undo(added);
  assert.deepEqual(undone.session.events, []);
  assert.equal(undone.past.length, 0);

  const redone = redo(undone);
  assert.deepEqual(redone.session.events, [CO]);
  assert.equal(redone.future.length, 0);
});

test("見方だけの変更は、元に戻す対象にならず、元に戻しても残る", () => {
  const added = commit(
    startHistory(EMPTY_SESSION),
    { ...EMPTY_SESSION, events: [CO] },
    "追加",
  );
  const looked = commit(added, {
    ...added.session,
    perspective: { id: "setsu", name: "セツ" },
  });
  assert.equal(looked.past.length, 1);

  const undone = undo(looked);
  assert.deepEqual(undone.session.events, []);
  assert.equal(undone.session.perspective.id, "setsu");
});

test("元に戻したあとに変えると、やり直せなくなる", () => {
  const added = commit(
    startHistory(EMPTY_SESSION),
    { ...EMPTY_SESSION, events: [CO] },
    "追加",
  );
  const changed = commit(
    undo(added),
    { ...EMPTY_SESSION, myRole: "BUG" },
    "役職",
  );
  assert.equal(changed.future.length, 0);
  assert.equal(redo(changed), changed);
});

test("変わらなければ、元に戻す対象を増やさない", () => {
  const start = startHistory(EMPTY_SESSION);
  assert.equal(commit(start, { ...EMPTY_SESSION }, "何もしない"), start);
  assert.equal(undo(start), start);
});
