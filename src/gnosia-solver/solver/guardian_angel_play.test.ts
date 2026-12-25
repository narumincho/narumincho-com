import assert from "node:assert/strict";
import { test } from "node:test";
import { GnosiaSolver } from "./solver.ts";
import { FULL_MATCH_3_SESSION } from "../data/sample_sessions/fullMatch3.ts";

test("GnosiaSolver - 実戦検証3（守護天使視点・15人・3グノーシア・Day 1〜Day 5）", () => {
  const sessionData = FULL_MATCH_3_SESSION.data;
  const solver = new GnosiaSolver(
    sessionData.settings,
    sessionData.events,
  );

  // 1. 客観視点（神視点）での計算
  const objectiveResult = solver.solve();
  assert.deepEqual(
    objectiveResult.hasContradiction,
    false,
    "客観視点で矛盾が発生してはならない",
  );
  assert.deepEqual(
    objectiveResult.totalPossibleWorlds > 0,
    true,
    "客観視点で可能世界が存在すること",
  );

  // 2. 主人公（守護天使）視点での計算
  const gaResult = solver.solve({
    perspectivePlayerId: "player",
    perspectiveRole: "GUARDIAN_ANGEL",
  });

  assert.deepEqual(
    gaResult.hasContradiction,
    false,
    "守護天使視点で矛盾が発生してはならない",
  );
  assert.deepEqual(
    gaResult.totalPossibleWorlds > 0,
    true,
    "守護天使視点で可能世界が存在すること",
  );

  // 主人公はGUARDIAN_ANGEL確定
  assert.deepEqual(gaResult.definiteRoles["player"], "GUARDIAN_ANGEL");

  // ジナとコメットは留守番確定
  assert.deepEqual(gaResult.definiteRoles["gina"], "GUARD_DUTY");
  assert.deepEqual(gaResult.definiteRoles["comet"], "GUARD_DUTY");

  // 人間（乗員）確定
  assert.deepEqual(gaResult.definiteRoles["setsu"], "CREW");
  assert.deepEqual(gaResult.definiteRoles["stella"], "CREW");
  assert.deepEqual(gaResult.definiteRoles["chipie"], "CREW");
  assert.deepEqual(gaResult.definiteRoles["sha_ming"], "CREW");
  assert.deepEqual(gaResult.definiteRoles["yuriko"], "CREW");

  // 可能世界数が15通りまで絞り込まれていること
  assert.deepEqual(gaResult.totalPossibleWorlds, 15);

  // 非グノーシア確定者 (グノーシア確率 0%)
  const nonGnosia = [
    "player",
    "setsu",
    "gina",
    "stella",
    "chipie",
    "comet",
    "remnan",
    "sha_ming",
    "yuriko",
  ];
  for (const pid of nonGnosia) {
    assert.deepEqual(
      gaResult.gnosiaProbabilities[pid],
      0,
      `${pid} は非グノーシア確定であるべき`,
    );
  }

  // しげみちは嘘看破されており人間陣営除外（CREW確率 0%）
  assert.deepEqual(
    gaResult.roleProbabilities["shigemichi"]?.["CREW"] ?? 0,
    0,
  );

  // グノーシア候補（オトメ、ジョナス、ククルシカ、SQ、しげみち、ラキオ）の確率確認
  assert.deepEqual((gaResult.gnosiaProbabilities["otome"] ?? 0) > 0.7, true);
  assert.deepEqual((gaResult.gnosiaProbabilities["jonas"] ?? 0) > 0.6, true);
  assert.deepEqual(
    (gaResult.gnosiaProbabilities["kukrushka"] ?? 0) > 0.6,
    true,
  );
  assert.deepEqual((gaResult.gnosiaProbabilities["sq"] ?? 0) > 0.4, true);
  assert.deepEqual(
    (gaResult.gnosiaProbabilities["shigemichi"] ?? 0) > 0.3,
    true,
  );
});
