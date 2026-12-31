import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_SESSIONS } from "../data/sampleSessions.ts";
import { GnosiaSolver } from "../solver/solver.ts";
import {
  EMPTY_SESSION,
  readSessionData,
  type Session,
  statusesOf,
} from "../state/session.ts";
import type { GameEvent, NewGameEvent, Role } from "../types.ts";
import {
  type Advice,
  type AdviceInput,
  advise,
  groupClose,
  type InvestigateAdvice,
  type LieAdvice,
  nightsLeft,
  publicEventsOf,
  type TargetAdvice,
} from "./advice.ts";
import {
  attackReasons,
  guardReasons,
  investigateReasons,
  lieLabel,
  lieLeads,
  lieReasons,
} from "./reasons.ts";

/** サンプルの試合の、はじめから count 件目までを、その人の目で見たもの */
function inputOf(
  sampleId: string,
  count: number,
  playerId: string,
  role: Role | undefined,
  comrades: ReadonlyArray<string> = [],
): AdviceInput {
  const sample = SAMPLE_SESSIONS.find((s) => s.id === sampleId);
  const read = readSessionData(sample?.data);
  if (!read.ok) throw new Error(read.error);
  return fromSession(
    { ...read.session, events: read.session.events.slice(0, count) },
    playerId,
    role,
    comrades,
  );
}

function fromSession(
  session: Session,
  playerId: string,
  role: Role | undefined,
  comrades: ReadonlyArray<string> = [],
): AdviceInput {
  const statuses = statusesOf(session, session.events);
  return {
    settings: session.settings,
    events: session.events,
    options: {
      perspectivePlayerId: playerId,
      perspectiveRole: role,
      gnosiaComrades: comrades,
    },
    aliveIds: session.settings.players.map((p) => p.id)
      .filter((id) => statuses[id] === "ALIVE"),
  };
}

function adviceOf(input: AdviceInput, kind: Advice["kind"]): Advice {
  const result = advise(input);
  if (result.status !== "ok") assert.fail(result.status);
  const advice = result.advices.find((a) => a.kind === kind);
  if (!advice) assert.fail(`${kind} がありません`);
  return advice;
}
function attack(input: AdviceInput): TargetAdvice {
  const advice = adviceOf(input, "ATTACK");
  return advice.kind === "ATTACK" ? advice : assert.fail(advice.kind);
}
function guard(input: AdviceInput): TargetAdvice {
  const advice = adviceOf(input, "GUARD");
  return advice.kind === "GUARD" ? advice : assert.fail(advice.kind);
}
function lie(input: AdviceInput): LieAdvice {
  const advice = adviceOf(input, "LIE");
  return advice.kind === "LIE" ? advice : assert.fail(advice.kind);
}
function investigate(input: AdviceInput): InvestigateAdvice {
  const advice = adviceOf(input, "INVESTIGATE");
  return advice.kind === "INVESTIGATE" ? advice : assert.fail(advice.kind);
}

const close = (actual: number | undefined, expected: number) =>
  assert.ok(
    actual !== undefined && Math.abs(actual - expected) < 1e-9,
    `${actual} ≠ ${expected}`,
  );

const COMRADES: ReadonlyArray<string> = ["sha_ming", "shigemichi"];
const comradeGame = (count: number, role: Role) =>
  inputOf(
    "gnosia-comrades-perspective",
    count,
    "player",
    role,
    role === "GNOSIA" ? COMRADES : [],
  );

test("グノーシア: 本物の役職者を先に、疑われている人をあとに襲う", () => {
  // エンジニアはセツと仲間の沙明が、ドクターはジナだけが名乗っている
  const { items } = attack(comradeGame(3, "GNOSIA"));
  assert.deepEqual(items.map((item) => item.playerIds[0]), [
    "gina",
    "setsu",
    "sq",
  ]);
  const [gina, setsu, others] = items;
  // 自分から見れば、2 人とも本物
  assert.equal(gina?.doctor, 1);
  assert.equal(setsu?.engineer, 1);
  // セツが消えると、同じエンジニアを名乗る沙明が疑われる
  assert.ok(setsu?.team && setsu.team.after > setsu.team.before + 0.05);
  assert.ok(gina?.team && gina.team.after === gina.team.before);
  assert.equal(gina.team.isSelfOnly, false);
  assert.ok((others?.score ?? 0) < 0);
  // 仲間は出さない
  assert.ok(!items.some((item) =>
    item.playerIds.some((id) => id === "player" || COMRADES.includes(id))
  ));
});

test("グノーシア: 仲間がエンジニアを騙ったあとは、自分は名乗らない", () => {
  const silentFirst = lie(comradeGame(3, "GNOSIA"));
  assert.deepEqual(silentFirst.items[0]?.lie, { kind: "SILENT" });
  // まだ本物しか名乗っていなければ、エンジニアを騙る
  const alone = lie(comradeGame(1, "GNOSIA"));
  assert.deepEqual(alone.items[0]?.lie, { kind: "CLAIM", role: "ENGINEER" });
  // 騙らないと、見つかったときに言い逃れできない
  const silent = alone.items.find((item) => item.lie.kind === "SILENT");
  assert.equal(silent?.caught, 1);
  assert.ok((alone.items[0]?.caught ?? 1) < 0.6);
  assert.equal(alone.items[0]?.claimants, 2);
});

test("AC主義者は、だれがグノーシアかを知らないものとして計算する", () => {
  const advice = lie(comradeGame(1, "AC_FOLLOWER"));
  assert.equal(advice.goal, "GNOSIA");
  assert.deepEqual(advice.items[0]?.lie, { kind: "CLAIM", role: "ENGINEER" });
  // 仲間の一覧が残っていても、AC主義者には関係ない
  const input = comradeGame(1, "AC_FOLLOWER");
  assert.deepEqual(
    lie({
      ...input,
      options: { ...input.options, gnosiaComrades: COMRADES },
    }).items,
    advice.items,
  );
});

test("バグは、自分が疑われないように名乗らない", () => {
  for (const count of [0, 1, 3]) {
    const advice = lie(comradeGame(count, "BUG"));
    assert.equal(advice.goal, "SELF");
    assert.deepEqual(advice.items[0]?.lie, { kind: "SILENT" });
    for (const item of advice.items) assert.equal(item.score, item.self);
  }
});

test("エンジニア: 結果でよく絞れる人を調べ、分かっている人は調べない", () => {
  const { items, known } = investigate(
    inputOf("full-match-1", 15, "player", "ENGINEER"),
  );
  // レムナンはグノーシアかどうかが半々に近く、沙明はほとんど敵だと分かっている
  assert.deepEqual(items.slice(0, 2).map((item) => item.playerIds), [
    ["remnan"],
    ["sha_ming"],
  ]);
  assert.deepEqual(known, [{ playerId: "otome", result: "HUMAN" }]);
  const [first] = items;
  assert.ok(first);
  close(
    first.remaining,
    first.gnosia ** 2 + first.bug ** 2 +
      (1 - first.gnosia - first.bug) ** 2,
  );
  assert.equal(first.ifHuman?.playerId, "sha_ming");
  assert.ok((first.ifHuman?.after ?? 0) > (first.ifHuman?.before ?? 1));
});

test("守護天使: 本物らしい役職者、人間だと分かっている人、怪しい人の順に守る", () => {
  const { items } = guard(
    inputOf("full-match-3", 30, "player", "GUARDIAN_ANGEL"),
  );
  assert.deepEqual(items.map((item) => item.playerIds), [
    ["raqio"],
    ["gina", "chipie", "comet", "sha_ming", "yuriko"],
    ["jonas"],
    ["kukrushka", "otome"],
  ]);
});

test("何も記録していなければ、差がないと分かる", () => {
  const engineer = investigate(
    inputOf("full-match-1", 0, "player", "ENGINEER"),
  );
  assert.equal(groupClose(engineer.items, (i) => i.remaining).length, 1);
  assert.equal(engineer.items[0]?.playerIds.length, 14);
  const angel = guard(inputOf("full-match-3", 0, "player", "GUARDIAN_ANGEL"));
  assert.equal(groupClose(angel.items, (i) => i.score).length, 1);
});

test("嘘の報告の疑いは、その報告を足してはじめから解いたものと同じ", () => {
  for (
    const input of [
      inputOf("full-match-1", 10, "sha_ming", "GNOSIA", ["remnan", "setsu"]),
      inputOf("full-match-3", 20, "raqio", "AC_FOLLOWER"),
      inputOf("double-disappearance-bug", 6, "player", "GNOSIA", [
        "remnan",
        "jonas",
      ]),
    ]
  ) {
    const me = input.options.perspectivePlayerId ?? "";
    const { items, isNext, stage } = lie(input);
    assert.equal(stage, "report");
    assert.ok(items.length > 0);
    for (const { lie, self, target } of items) {
      if (lie.kind !== "REPORT") assert.fail("報告ではありません");
      for (const targetId of lie.targetIds) {
        const drafts: ReadonlyArray<NewGameEvent> = [
          ...(isNext ? [{ type: "DAY_CHANGE" as const }] : []),
          lie.role === "ENGINEER"
            ? {
              type: "INVESTIGATION",
              investigatorId: me,
              targetId,
              result: lie.result,
            }
            : {
              type: "DOCTOR_REPORT",
              reporterId: me,
              targetId,
              result: lie.result,
            },
        ];
        const added = drafts.map((ev, i): GameEvent => ({
          ...ev,
          id: `${i}`,
          day: 9,
        }));
        const solved = new GnosiaSolver(input.settings, [
          ...publicEventsOf(input.events),
          ...added,
        ]).solve();
        close(self, solved.enemyProbabilities[me] ?? NaN);
        close(target, solved.enemyProbabilities[targetId] ?? NaN);
      }
    }
  }
});

test("すぐに嘘だと決まる報告は、すすめずに分けて出す", () => {
  // セツは前の夜に消えたので、グノーシアではありえない
  const { items, broken } = lie(
    inputOf("full-match-3", 20, "raqio", "GNOSIA", ["kukrushka", "otome"]),
  );
  assert.deepEqual(broken, [{
    kind: "REPORT",
    role: "ENGINEER",
    targetIds: ["setsu"],
    result: "GNOSIA",
  }]);
  assert.ok(items.every((item) => !item.isBroken));
});

test("自分だけが知っていることは、ほかの人から見た疑いに混ぜない", () => {
  const input = inputOf("double-disappearance-bug", 8, "player", "GNOSIA", [
    "remnan",
    "jonas",
  ]);
  assert.ok(input.events.some((ev) => ev.type === "GNOSIA_ATTACK"));
  const withLie: ReadonlyArray<GameEvent> = [
    {
      id: "lie",
      day: 1,
      type: "DEFINITE_LIE",
      targetId: "stella",
      witnessId: "player",
    },
    ...input.events,
  ];
  const numbers = (advice: LieAdvice) =>
    advice.items.map(({ now, self, target }) => [now, self, target]);
  assert.deepEqual(
    numbers(lie({ ...input, events: withLie })),
    numbers(lie(input)),
  );
  // 自分の判断には使う: 本物のエンジニアはジナだと分かる
  const gina = attack({ ...input, events: withLie }).items.find((item) =>
    item.playerIds.includes("gina")
  );
  assert.equal(gina?.engineer, 1);
});

test("最後の夜は、襲撃が効くかどうかだけで並べる", () => {
  const players = EMPTY_SESSION.settings.players.slice(0, 5);
  const [me, a, b, frozen] = players.map((p) => p.id);
  assert.ok(me && a && b && frozen);
  const session: Session = {
    ...EMPTY_SESSION,
    settings: {
      players,
      roles: {
        gnosiaCount: 1,
        hasEngineer: true,
        hasDoctor: false,
        hasGuardianAngel: false,
        hasGuardDuty: false,
        hasACFollower: false,
        hasBug: true,
      },
      allowHiddenRoles: false,
    },
    events: [
      { id: "1", day: 1, type: "CO", playerId: a, claimedRole: "ENGINEER" },
      { id: "2", day: 1, type: "VOTE", frozenPlayerId: frozen },
      { id: "3", day: 1, type: "DISAPPEARANCE", disappearedPlayerIds: [b] },
      { id: "4", day: 2, type: "DAY_CHANGE" },
    ],
  };
  // 3 人残った昼は、まだ投票がある
  assert.equal(attack(fromSession(session, me, "GNOSIA")).isLastNight, false);
  const night: Session = {
    ...session,
    events: session.events.slice(0, 2),
    settings: { ...session.settings, players: players.slice(0, 4) },
  };
  const advice = attack(fromSession(night, me, "GNOSIA"));
  assert.equal(advice.isLastNight, true);
  assert.deepEqual(advice.items[0]?.playerIds, [a]);
  close(advice.items[0]?.score, 1);
});

test("残りの夜は、グノーシアが半分になるまで 1 日 2 人ずつ減るとして数える", () => {
  // 人間 12・グノーシア 3 の 1 日目: 投票と襲撃のたびに 11-10, 9-8, 7-6, 5-4, 次の投票で 3 対 3
  assert.equal(nightsLeft(12, 3, false), 4);
  assert.equal(nightsLeft(11, 3, true), 4);
  assert.equal(nightsLeft(2, 1, true), 1);
  assert.equal(nightsLeft(2, 1, false), 1);
});

test("おすすめを出せないときは、その理由を返す", () => {
  const status = (input: AdviceInput) => advise(input).status;
  const input = inputOf("full-match-3", 41, "player", undefined);
  assert.equal(status(input), "no-role");
  assert.equal(
    status(inputOf("full-match-3", 41, "player", "CREW")),
    "nothing",
  );
  assert.equal(status(inputOf("full-match-3", 41, "stella", "BUG")), "dead");
  // ラキオは、この時点の記録ではグノーシアになれない
  assert.equal(
    status(inputOf("full-match-3", 41, "raqio", "GNOSIA", ["otome", "setsu"])),
    "broken",
  );
});

test("どのサンプルのどの時点でも、おすすめと根拠を出せる", () => {
  const roles: ReadonlyArray<Role> = [
    "GNOSIA",
    "AC_FOLLOWER",
    "BUG",
    "ENGINEER",
    "GUARDIAN_ANGEL",
  ];
  let count = 0;
  for (const { id, data } of SAMPLE_SESSIONS) {
    const nameOf = (playerId: string) =>
      data.settings.players.find((p) => p.id === playerId)?.name ?? playerId;
    for (const at of [0, 5, data.events.length]) {
      for (const playerId of ["player", "raqio"]) {
        if (!data.settings.players.some((p) => p.id === playerId)) continue;
        for (const role of roles) {
          const result = advise(inputOf(id, at, playerId, role));
          if (result.status !== "ok") continue;
          for (const advice of result.advices) {
            count++;
            const reasons = advice.kind === "LIE"
              ? advice.items.flatMap((item) => [
                lieLabel(item.lie, nameOf),
                ...lieReasons(item, advice),
              ])
              : advice.kind === "INVESTIGATE"
              ? advice.items.flatMap((item) => investigateReasons(item, nameOf))
              : advice.items.flatMap((item) =>
                advice.kind === "ATTACK"
                  ? attackReasons(item, advice)
                  : guardReasons(item, advice)
              );
            for (const reason of reasons) {
              assert.doesNotMatch(reason, /NaN|undefined|Infinity|-\d/);
            }
            const chances = advice.kind === "LIE"
              ? advice.items.flatMap((i) => [i.score, i.now, i.self])
              : advice.kind === "INVESTIGATE"
              ? advice.items.map((i) => i.remaining)
              : advice.items.flatMap((i) => [i.engineer, i.gnosia, i.bug]);
            for (const chance of chances) {
              assert.ok(chance >= -1e-9 && chance <= 1 + 1e-9, `${chance}`);
            }
          }
        }
      }
    }
  }
  assert.ok(count > 60, `${count} 件`);
});

test("グノーシア: 仲間を選んでいないときは、襲撃の根拠を自分への疑いとして書く", () => {
  const input = inputOf("gnosia-comrades-perspective", 3, "player", "GNOSIA");
  const advice = attack(input);
  const item = advice.items.find(({ team }) =>
    team && Math.abs(team.after - team.before) >= 0.01
  );
  if (!item) assert.fail("疑いの変わる相手がいません");
  assert.equal(item.team?.isSelfOnly, true);
  assert.ok(
    attackReasons(item, advice).some((s) => s.includes("自分への疑い")),
  );
  // 嘘のほうは、仲間かもしれない人も重みを付けて平均に入れる
  assert.equal(lie(input).isWeighted, true);
  assert.equal(
    lie(inputOf("gnosia-comrades-perspective", 3, "player", "GNOSIA", COMRADES))
      .isWeighted,
    false,
  );
});

test("報告の嘘: 見破られる見込みを混ぜたときは、そのことを一覧の前に書く", () => {
  const advice = lie(
    inputOf("gnosia-comrades-perspective", 3, "sha_ming", "GNOSIA", [
      "player",
      "shigemichi",
    ]),
  );
  assert.equal(advice.stage, "report");
  const mixed = advice.items.find((item) => item.exposed !== undefined);
  assert.ok(mixed && mixed.score > mixed.now);
  assert.ok(lieLeads(advice).some((s) => s.includes("見破られる見込み")));
});
