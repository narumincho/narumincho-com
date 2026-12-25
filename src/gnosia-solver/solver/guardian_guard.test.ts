import assert from "node:assert/strict";
import { test } from "node:test";
import { GnosiaSolver } from "./solver.ts";
import type { GameEvent, GameSettings } from "../types.ts";

test("GUARDIAN_GUARD - 自分が守護天使で護衛成功（犠牲者ゼロ）により非グノーシア確定", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "自分" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
      { id: "sq", name: "SQ" },
      { id: "raqio", name: "ラキオ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: false,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: false, // バグなし
    },
    allowHiddenRoles: false,
  };

  const events: ReadonlyArray<GameEvent> = [
    {
      id: "1",
      day: 1,
      type: "VOTE",
      frozenPlayerId: "setsu",
    },
    {
      id: "2",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "gina",
    },
    {
      id: "3",
      day: 1,
      type: "DISAPPEARANCE",
      disappearedPlayerIds: [], // 平和（犠牲者ゼロ）
    },
  ];

  const solver = new GnosiaSolver(settings, events);
  const result = solver.solve({
    perspectivePlayerId: "player",
    perspectiveRole: "GUARDIAN_ANGEL",
  });

  assert.deepEqual(result.hasContradiction, false);
  assert.deepEqual(result.definiteRoles["player"], "GUARDIAN_ANGEL");
  // バグ不在かつ平和になったため、ジナの護衛成功（襲撃対象だった）が確定 -> グノーシア確率0%
  assert.deepEqual(result.gnosiaProbabilities["gina"], 0);
  assert.deepEqual(result.roleProbabilities["gina"]?.["GNOSIA"], 0);
});

test("GUARDIAN_GUARD - 護衛対象がその夜に消滅（バグ蒸発でもない）した場合は破綻を検知", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "自分" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
      { id: "sq", name: "SQ" },
      { id: "raqio", name: "ラキオ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: false,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: false,
    },
    allowHiddenRoles: false,
  };

  const events: ReadonlyArray<GameEvent> = [
    {
      id: "1",
      day: 1,
      type: "VOTE",
      frozenPlayerId: "setsu",
    },
    {
      id: "2",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "gina",
    },
    {
      id: "3",
      day: 1,
      type: "DISAPPEARANCE",
      disappearedPlayerIds: ["gina"], // 護衛されたはずのジナが消滅
    },
  ];

  const solver = new GnosiaSolver(settings, events);
  const result = solver.solve({
    perspectivePlayerId: "player",
    perspectiveRole: "GUARDIAN_ANGEL",
  });

  // 守護天使の護衛対象が襲撃で消滅することはあり得ないため矛盾
  assert.deepEqual(result.hasContradiction, true);
});

test("GUARDIAN_GUARD - 自分自身を守ろうとした場合は破綻を検知", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "自分" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: false,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: false,
    },
    allowHiddenRoles: false,
  };

  const events: ReadonlyArray<GameEvent> = [
    {
      id: "1",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "player", // 自分自身を護衛
    },
  ];

  const solver = new GnosiaSolver(settings, events);
  const result = solver.solve();

  assert.deepEqual(result.hasContradiction, true);
});

test("GUARDIAN_GUARD - 守護天使が存在しない設定で護衛イベントがある場合は破綻を検知", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "自分" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: false,
      hasDoctor: false,
      hasGuardianAngel: false, // 守護天使なし
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: false,
    },
    allowHiddenRoles: false,
  };

  const events: ReadonlyArray<GameEvent> = [
    {
      id: "1",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "gina",
    },
  ];

  const solver = new GnosiaSolver(settings, events);
  const result = solver.solve();

  assert.deepEqual(result.hasContradiction, true);
});

test("GUARDIAN_GUARD - 複数夜にわたる護衛（プレイヤーズ）の記録と推論", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "自分" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
      { id: "sq", name: "SQ" },
      { id: "raqio", name: "ラキオ" },
      { id: "stella", name: "ステラ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: false,
      hasDoctor: true,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: false,
    },
    allowHiddenRoles: false,
  };

  // Day 1: ジナがドクターCO。セツ冷凍。ジナ護衛 -> 平和 (ジナ白確定、真ドクター確定)
  // Day 2: ジナが「セツは人間」と報告。ラキオ冷凍。SQ護衛 -> ステラ消滅
  // Day 3: ジナが「ラキオは人間」と報告。
  const events: ReadonlyArray<GameEvent> = [
    { id: "1", day: 1, type: "CO", playerId: "gina", claimedRole: "DOCTOR" },
    { id: "2", day: 1, type: "VOTE", frozenPlayerId: "setsu" },
    {
      id: "3",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "gina",
    },
    { id: "4", day: 1, type: "DISAPPEARANCE", disappearedPlayerIds: [] },
    {
      id: "5",
      day: 2,
      type: "DOCTOR_REPORT",
      reporterId: "gina",
      targetId: "setsu",
      result: "HUMAN",
    },
    { id: "6", day: 2, type: "VOTE", frozenPlayerId: "raqio" },
    {
      id: "7",
      day: 2,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "sq",
    },
    {
      id: "8",
      day: 2,
      type: "DISAPPEARANCE",
      disappearedPlayerIds: ["stella"],
    },
    {
      id: "9",
      day: 3,
      type: "DOCTOR_REPORT",
      reporterId: "gina",
      targetId: "raqio",
      result: "HUMAN",
    },
  ];

  const solver = new GnosiaSolver(settings, events);
  const result = solver.solve({
    perspectivePlayerId: "player",
    perspectiveRole: "GUARDIAN_ANGEL",
  });

  assert.deepEqual(result.hasContradiction, false);
  assert.deepEqual(result.definiteRoles["player"], "GUARDIAN_ANGEL");
  // ジナはDay 1の護衛成功により真ドクター確定
  assert.deepEqual(result.definiteRoles["gina"], "DOCTOR");
  // ステラは消滅したためグノーシア確率0%
  assert.deepEqual(result.gnosiaProbabilities["stella"], 0);
  // セツ・ラキオはドクター判定で人間、ジナは真ドクター、自分は守護天使、ステラは消滅 -> 残るSQがグノーシア100%確定
  assert.deepEqual(result.gnosiaProbabilities["sq"], 1.0);
  assert.deepEqual(result.definiteRoles["sq"], "GNOSIA");
});

test("GUARDIAN_GUARD - 護衛対象が消滅した場合はバグ100%確定", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "自分" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
      { id: "sq", name: "SQ" },
      { id: "raqio", name: "ラキオ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: true,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: true,
    },
    allowHiddenRoles: false,
  };

  // Day 1: ジナを守ったが、翌朝ジナが消滅
  // 護衛により襲撃死はあり得ないため、ジナは真エンジニアによる調査蒸発＝バグ確定！
  const events: ReadonlyArray<GameEvent> = [
    {
      id: "1",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "gina",
    },
    { id: "2", day: 1, type: "DISAPPEARANCE", disappearedPlayerIds: ["gina"] },
  ];

  const solver = new GnosiaSolver(settings, events);
  const result = solver.solve({
    perspectivePlayerId: "player",
    perspectiveRole: "GUARDIAN_ANGEL",
  });

  assert.deepEqual(result.hasContradiction, false);
  assert.deepEqual(result.definiteRoles["player"], "GUARDIAN_ANGEL");
  assert.deepEqual(result.definiteRoles["gina"], "BUG");
  assert.deepEqual(result.roleProbabilities["gina"]?.["BUG"], 1.0);
});

test("GUARDIAN_GUARD - 2人消滅時に護衛対象が含まれる場合、護衛対象がバグ確定でもう1人が襲撃死", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "自分" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
      { id: "sq", name: "SQ" },
      { id: "raqio", name: "ラキオ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: true,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: true,
    },
    allowHiddenRoles: false,
  };

  // ジナを守ったが、夜が明けてジナとセツの2人が消滅
  // ジナは護衛されていたため襲撃死は不可 -> ジナがバグ確定、セツが襲撃死確定！
  const events: ReadonlyArray<GameEvent> = [
    {
      id: "1",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "gina",
    },
    {
      id: "2",
      day: 1,
      type: "DISAPPEARANCE",
      disappearedPlayerIds: ["gina", "setsu"],
    },
  ];

  const solver = new GnosiaSolver(settings, events);
  const result = solver.solve({
    perspectivePlayerId: "player",
    perspectiveRole: "GUARDIAN_ANGEL",
  });

  assert.deepEqual(result.hasContradiction, false);
  assert.deepEqual(result.definiteRoles["gina"], "BUG");
  // セツは襲撃死なのでバグでもグノーシアでもない
  assert.deepEqual(result.roleProbabilities["setsu"]?.["BUG"], 0);
  assert.deepEqual(result.gnosiaProbabilities["setsu"], 0);
});

test("GUARDIAN_GUARD - 護衛対象が消滅したが真エンジニアが他者を調査していた場合は破綻検知", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "自分" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
      { id: "sq", name: "SQ" },
      { id: "raqio", name: "ラキオ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: true,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: true,
    },
    allowHiddenRoles: false,
  };

  // ジナを守ってジナが消滅したが、唯一のエンジニアCOであるセツが「ラキオを調査」と報告
  // 真エンジニアがジナを調査していないためジナが蒸発することはあり得ず破綻
  const events: ReadonlyArray<GameEvent> = [
    { id: "1", day: 1, type: "CO", playerId: "setsu", claimedRole: "ENGINEER" },
    {
      id: "2",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "gina",
    },
    { id: "3", day: 1, type: "DISAPPEARANCE", disappearedPlayerIds: ["gina"] },
    {
      id: "4",
      day: 2,
      type: "INVESTIGATION",
      investigatorId: "setsu",
      targetId: "raqio",
      result: "HUMAN",
    },
  ];

  const solver = new GnosiaSolver(settings, events);
  const result = solver.solve({
    perspectivePlayerId: "player",
    perspectiveRole: "GUARDIAN_ANGEL",
  });

  assert.deepEqual(result.hasContradiction, true);
});

test("GUARDIAN_GUARD - 護衛は守った人の視点でのみ使い、客観視点では使わない", () => {
  const settings: GameSettings = {
    players: [
      { id: "player", name: "主人公" },
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
      { id: "stella", name: "ステラ" },
      { id: "kukrushka", name: "ククルシカ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: true,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: true,
    },
    allowHiddenRoles: false,
  };
  const events: ReadonlyArray<GameEvent> = [
    { id: "1", day: 1, type: "VOTE", frozenPlayerId: "stella" },
    {
      id: "2",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "player",
      targetId: "setsu",
    },
    { id: "3", day: 1, type: "DISAPPEARANCE", disappearedPlayerIds: ["setsu"] },
  ];
  const solver = new GnosiaSolver(settings, events);

  // 客観視点: 主人公の護衛は分からないので、セツは襲撃死の可能性もありバグ確定にはならない
  const objective = solver.solve();
  assert.deepEqual(objective.hasContradiction, false);
  assert.deepEqual((objective.roleProbabilities["setsu"]?.BUG ?? 0) < 1, true);

  // 主人公視点: 守護天使が護衛したセツが消えたのでバグ確定
  const asGuarder = solver.solve({ perspectivePlayerId: "player" });
  assert.deepEqual(asGuarder.hasContradiction, false);
  assert.deepEqual(asGuarder.roleProbabilities["player"]?.GUARDIAN_ANGEL, 1);
  assert.deepEqual(asGuarder.roleProbabilities["setsu"]?.BUG, 1);

  // 別の人物の視点でも護衛は使わない
  const asGina = solver.solve({ perspectivePlayerId: "gina" });
  assert.deepEqual((asGina.roleProbabilities["setsu"]?.BUG ?? 0) < 1, true);
});

test("GUARDIAN_GUARD - 主人公以外が守った護衛も、その人の視点でのみ使う", () => {
  const settings: GameSettings = {
    players: [
      { id: "setsu", name: "セツ" },
      { id: "gina", name: "ジナ" },
      { id: "sq", name: "SQ" },
      { id: "raqio", name: "ラキオ" },
      { id: "stella", name: "ステラ" },
    ],
    roles: {
      gnosiaCount: 1,
      hasEngineer: false,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: false,
    },
    allowHiddenRoles: false,
  };
  const events: ReadonlyArray<GameEvent> = [
    { id: "1", day: 1, type: "VOTE", frozenPlayerId: "stella" },
    {
      id: "2",
      day: 1,
      type: "GUARDIAN_GUARD",
      guarderId: "gina",
      targetId: "sq",
    },
    { id: "3", day: 1, type: "DISAPPEARANCE", disappearedPlayerIds: [] },
  ];
  const solver = new GnosiaSolver(settings, events);

  // ジナ視点: ジナは守護天使、SQ を護衛して平和 → SQ は非グノーシア
  const asGina = solver.solve({ perspectivePlayerId: "gina" });
  assert.deepEqual(asGina.hasContradiction, false);
  assert.deepEqual(asGina.roleProbabilities["gina"]?.GUARDIAN_ANGEL, 1);
  assert.deepEqual(asGina.gnosiaProbabilities["sq"], 0);

  // 客観視点ではジナが守護天使とは決まらない
  const objective = solver.solve();
  assert.deepEqual(
    (objective.roleProbabilities["gina"]?.GUARDIAN_ANGEL ?? 0) < 1,
    true,
  );
});
