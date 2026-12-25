import assert from "node:assert/strict";
import { test } from "node:test";
import { GnosiaSolver } from "./solver.ts";
import type { GameEvent, GameSettings } from "../types.ts";

const settings: GameSettings = {
  players: [
    { id: "player", name: "主人公" },
    { id: "setsu", name: "セツ" },
    { id: "gina", name: "ジナ" },
    { id: "sq", name: "SQ" },
    { id: "raqio", name: "ラキオ" },
    { id: "stella", name: "ステラ" },
  ],
  roles: {
    gnosiaCount: 2,
    hasEngineer: false,
    hasDoctor: false,
    hasGuardianAngel: true,
    hasGuardDuty: false,
    hasACFollower: false,
    hasBug: false,
  },
  allowHiddenRoles: false,
};

// 主人公がセツを襲撃したが平和 → グノーシア視点ではセツが守護天使に守られた (= 非グノーシア)
const events: ReadonlyArray<GameEvent> = [
  { id: "1", day: 1, type: "VOTE", frozenPlayerId: "stella" },
  {
    id: "2",
    day: 1,
    type: "GNOSIA_ATTACK",
    attackerId: "player",
    targetId: "setsu",
  },
  { id: "3", day: 1, type: "DISAPPEARANCE", disappearedPlayerIds: [] },
];

test("GNOSIA_ATTACK - 客観視点では襲撃先を使わない", () => {
  const result = new GnosiaSolver(settings, events).solve();
  assert.deepEqual(result.hasContradiction, false);
  // 主人公がグノーシアとは決まらず、セツも非グノーシアとは決まらない
  assert.deepEqual((result.roleProbabilities["player"]?.GNOSIA ?? 0) < 1, true);
  assert.deepEqual((result.gnosiaProbabilities["setsu"] ?? 0) > 0, true);
});

test("GNOSIA_ATTACK - 襲撃者本人の視点では襲撃者がグノーシア、襲撃先が非グノーシア", () => {
  const result = new GnosiaSolver(settings, events).solve({
    perspectivePlayerId: "player",
  });
  assert.deepEqual(result.hasContradiction, false);
  assert.deepEqual(result.roleProbabilities["player"]?.GNOSIA, 1);
  assert.deepEqual(result.gnosiaProbabilities["setsu"], 0);
});

test("GNOSIA_ATTACK - 仲間のグノーシアの視点でも使う", () => {
  const result = new GnosiaSolver(settings, events).solve({
    perspectivePlayerId: "gina",
    perspectiveRole: "GNOSIA",
    gnosiaComrades: ["player"],
  });
  assert.deepEqual(result.hasContradiction, false);
  assert.deepEqual(result.roleProbabilities["player"]?.GNOSIA, 1);
  assert.deepEqual(result.gnosiaProbabilities["setsu"], 0);
});

test("GNOSIA_ATTACK - グノーシア陣営以外の視点では使わない", () => {
  const result = new GnosiaSolver(settings, events).solve({
    perspectivePlayerId: "sq",
  });
  assert.deepEqual(result.hasContradiction, false);
  assert.deepEqual((result.gnosiaProbabilities["setsu"] ?? 0) > 0, true);
});

test("GNOSIA_ATTACK - 自分自身を襲撃した記録は破綻", () => {
  const selfAttack: ReadonlyArray<GameEvent> = [
    {
      id: "1",
      day: 1,
      type: "GNOSIA_ATTACK",
      attackerId: "gina",
      targetId: "gina",
    },
  ];
  const result = new GnosiaSolver(settings, selfAttack).solve();
  assert.deepEqual(result.hasContradiction, true);
});
