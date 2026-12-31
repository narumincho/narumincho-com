import type {
  ClaimedRole,
  GameEvent,
  GameSettings,
  ReportJudgement,
  Role,
  SolverResult,
} from "../types.ts";
import { GnosiaSolver, type SolverOptions } from "../solver/solver.ts";
import { type Phase, phaseOf } from "../state/actions.ts";
import { claimedRolesOf, currentDayOf } from "../state/session.ts";

/**
 * 役職ごとの、有利な行動の計算。
 *
 * 2 つの見方を分けて使う。
 * - own: 自分だけが知っていること (自分の役職・仲間・自分の調査や襲撃) も使った見方
 * - pub: みんなに見えていること (名乗り出・報告・投票・消滅) だけの見方
 *
 * どちらも、ありうる配役を同じ重みで数えたもの。性格や話し方、だれが何を信じるかは入っていない。
 * 出した数は順位を決めるためのもので、勝つ確率ではない
 */
export type AdviceInput = {
  readonly settings: GameSettings;
  readonly events: ReadonlyArray<GameEvent>;
  readonly options: SolverOptions;
  /** 生きている人。参加者の並び順 */
  readonly aliveIds: ReadonlyArray<string>;
};

/** 夜に消えたときに、人間側とグノーシアのどちらがどれだけ得をするか */
export type TargetItem = {
  /** 数字がどれも同じになる人は、1 つにまとめる */
  readonly playerIds: ReadonlyArray<string>;
  readonly score: number;
  /** 自分から見た、本物のエンジニア・ドクターの確率 */
  readonly engineer: number;
  readonly doctor: number;
  /** 自分から見た、襲撃が効かない人 (バグ) の確率 */
  readonly bug: number;
  /** 自分から見た、グノーシアの確率 (襲うときは、まだ選んでいない仲間かもしれない確率) */
  readonly gnosia: number;
  /** 自分から見た、AC主義者の確率 (襲うときだけ) */
  readonly acFollower?: number;
  /** ほかの人から見た、グノーシアの確率。消えると、グノーシアではないと分かる (襲うときだけ) */
  readonly publicGnosia?: number;
  /** この人が消える前とあとの、生きている仲間への疑いの平均 (襲うときの、上のほうの人だけ) */
  readonly team?: {
    readonly before: number;
    readonly after: number;
    /** 自分しか分かっていない (仲間をまだ選んでいない) */
    readonly isSelfOnly: boolean;
  };
};

export type TargetAdvice = {
  readonly kind: "ATTACK" | "GUARD";
  readonly items: ReadonlyArray<TargetItem>;
  /** 本物のエンジニア・ドクターが残りの夜に減らせる、ありうる配役の割合 */
  readonly engineerValue: number;
  readonly doctorValue: number;
  /** いまのままなら、多くてあと何回夜が来るか */
  readonly nights: number;
  /** 今夜 1 人消えると、グノーシアの人数が残りの半分になるか */
  readonly isLastNight: boolean;
  /** バグが生きている確率 */
  readonly bugAlive: number;
};

export type InvestigateItem = {
  /** 数字がどれも同じになる人は、1 つにまとめる */
  readonly playerIds: ReadonlyArray<string>;
  /** 調べたあとに残る、ありうる配役の割合の平均。小さいほどよい */
  readonly remaining: number;
  readonly gnosia: number;
  readonly bug: number;
  /** 人間と出たとき・グノーシアと出たときに、ほかの人でいちばん怪しくなる人 (上のほうの人だけ) */
  readonly ifHuman?: Suspect | undefined;
  readonly ifGnosia?: Suspect | undefined;
};

/** その結果のあとで、いちばんグノーシアの確率が高い、ほかの人 */
export type Suspect = {
  readonly playerId: string;
  readonly before: number;
  readonly after: number;
  /** 同じ確率で並ぶ人の数 (本人も数える) */
  readonly count: number;
};

export type InvestigateAdvice = {
  readonly kind: "INVESTIGATE";
  readonly items: ReadonlyArray<InvestigateItem>;
  /** 結果がもう分かっていて、調べても新しいことが出ない人 */
  readonly known: ReadonlyArray<
    { readonly playerId: string; readonly result: ReportJudgement }
  >;
};

export type Lie =
  | { readonly kind: "SILENT" }
  | { readonly kind: "CLAIM"; readonly role: "ENGINEER" | "DOCTOR" }
  | {
    readonly kind: "REPORT";
    readonly role: "ENGINEER" | "DOCTOR";
    /** この人たちのうち、だれを報告しても、数字は同じ */
    readonly targetIds: ReadonlyArray<string>;
    readonly result: ReportJudgement;
  };

export type LieItem = {
  readonly lie: Lie;
  /**
   * 守りたい人への、ほかの人からの疑い (敵の確率) の見込み。小さいほどよい。
   * グノーシアは自分と仲間の平均、AC主義者はグノーシアでありうる人の平均、バグは自分
   */
  readonly score: number;
  /** 嘘をついた直後の、守りたい人への疑い */
  readonly now: number;
  /** 嘘をついた直後の、自分への疑い */
  readonly self: number;
  /** 記録だけで嘘だと決まってしまうか */
  readonly isBroken: boolean;
  /** 同じ役職を名乗る人が、自分も入れて何人になるか (名乗り出のときだけ) */
  readonly claimants?: number | undefined;
  /** 本物のエンジニアが守りたい人を見つけて報告したときの、その人への疑い (名乗り出のときだけ) */
  readonly caught?: number | undefined;
  /** 本物の結果とちがう報告になる確率 (報告のときだけ) */
  readonly wrong?: number | undefined;
  /** 報告した相手への、報告のあとの疑い */
  readonly target?: number | undefined;
  /** 相手が冷凍されて、本物のドクターにちがう結果を出されたときの、自分への疑い */
  readonly exposed?: number | undefined;
};

export type LieAdvice = {
  readonly kind: "LIE";
  readonly goal: "TEAM" | "GNOSIA" | "SELF";
  /** claim: まだ名乗っていない / report: 名乗った役職の報告 / wait: 報告する相手がまだ決まっていない */
  readonly stage: "claim" | "report" | "wait";
  readonly role?: "ENGINEER" | "DOCTOR" | undefined;
  /** 今日の報告はもう記録したので、次の朝の報告を考えているか */
  readonly isNext: boolean;
  /** 何も言わないときの、自分への疑い */
  readonly selfBefore: number;
  readonly nowBefore: number;
  /** 平均に、守りたい人かどうかが決まっていない人が入っている */
  readonly isWeighted: boolean;
  /** 残りの夜に、本物のエンジニアに調べられる確率のめやす */
  readonly investigated: number;
  /** まだ名乗り出がなく、これから本物が名乗り出るものとして考えた役職 */
  readonly assumed: ReadonlyArray<ClaimedRole>;
  readonly items: ReadonlyArray<LieItem>;
  /** 言った時点で、記録だけから嘘だと決まる報告 */
  readonly broken: ReadonlyArray<Extract<Lie, { readonly kind: "REPORT" }>>;
  /** 良いものだけを items に入れたときの、残りの報告の数 */
  readonly omitted: number;
};

export type Advice = TargetAdvice | InvestigateAdvice | LieAdvice;

export type AdviceResult =
  | {
    readonly status: "ok";
    readonly role: Role;
    readonly phase: Phase;
    readonly advices: ReadonlyArray<Advice>;
  }
  | { readonly status: "broken" | "dead" | "no-role" | "nothing" };

export type OnProgress = (done: number) => void;

const EPSILON = 1e-9;
/** これより差が小さいものは、同じとして並べる */
const SAME = 0.01;
/** くわしい根拠まで計算する、上からの行の数 */
const DETAILED = 4;
/** 報告の嘘は、相手と結果の組み合わせが多いので、良いほうからこの数だけ出す */
const REPORTS = 5;

/** 何をすすめる役職か */
export function advisesRole(role: Role | undefined): boolean {
  return role === "GNOSIA" || role === "AC_FOLLOWER" || role === "BUG" ||
    role === "ENGINEER" || role === "GUARDIAN_ANGEL";
}

/** みんなに見えていることだけにする。気づいた嘘と密告も、ほかの人は知らないものとして外す */
export function publicEventsOf(
  events: ReadonlyArray<GameEvent>,
): ReadonlyArray<GameEvent> {
  return events.flatMap((ev): ReadonlyArray<GameEvent> => {
    switch (ev.type) {
      case "GNOSIA_ATTACK":
      case "GUARDIAN_GUARD":
      case "DEFINITE_LIE":
        return [];
      case "DISAPPEARANCE":
      case "NO_ATTACK":
        return [
          ev.guardedPlayerId === undefined
            ? ev
            : { ...ev, guardedPlayerId: undefined },
        ];
      default:
        return [ev];
    }
  });
}

/** 画面に出る数字 (1% きざみ) がどれも同じになる人を、1 つにまとめる */
function mergeSame<T extends { readonly playerIds: ReadonlyArray<string> }>(
  items: ReadonlyArray<T>,
): ReadonlyArray<T> {
  const merged = new Map<string, T>();
  for (const item of items) {
    const key = JSON.stringify(
      Object.values(item).filter((v) => typeof v === "number")
        .map((v) => Math.round(v * 100)),
    );
    const same = merged.get(key);
    merged.set(
      key,
      same
        ? { ...same, playerIds: [...same.playerIds, ...item.playerIds] }
        : item,
    );
  }
  return [...merged.values()];
}

/** 差がほとんど無いものを、1 つの順位にまとめる。items は良い順に並んでいること */
export function groupClose<T>(
  items: ReadonlyArray<T>,
  valueOf: (item: T) => number,
): ReadonlyArray<ReadonlyArray<T>> {
  const groups: Array<Array<T>> = [];
  for (const item of items) {
    const group = groups.at(-1);
    const first = group?.[0];
    if (
      group && first !== undefined &&
      Math.abs(valueOf(first) - valueOf(item)) < SAME
    ) group.push(item);
    else groups.push([item]);
  }
  return groups;
}

/** 仮の出来事。日付と ID は計算に使わない */
type Draft = GameEvent extends infer E
  ? E extends GameEvent ? Omit<E, "id" | "day"> : never
  : never;

type Context = {
  readonly settings: GameSettings;
  readonly me: string;
  readonly role: Role;
  readonly alive: ReadonlyArray<string>;
  /** 自分以外の生きている人 */
  readonly others: ReadonlyArray<string>;
  readonly events: ReadonlyArray<GameEvent>;
  readonly pubEvents: ReadonlyArray<GameEvent>;
  readonly own: SolverResult;
  readonly pub: SolverResult;
  readonly phase: Phase;
  readonly nights: number;
  readonly aliveGnosia: number;
  /** 記録のあとに仮の出来事が起きたときの、自分の見方とみんなの見方 */
  readonly ownAfter: (...drafts: ReadonlyArray<Draft>) => SolverResult;
  readonly pubAfter: (...drafts: ReadonlyArray<Draft>) => SolverResult;
  /** pubAfter のうち、自分が名乗ったとおりの役職である配役だけ */
  readonly pubIfReal: (
    role: Role,
    ...drafts: ReadonlyArray<Draft>
  ) => SolverResult;
};

const probability = (result: SolverResult, id: string, role: Role): number =>
  result.roleProbabilities[id]?.[role] ?? 0;
const suspicion = (
  result: Pick<SolverResult, "enemyProbabilities">,
  id: string,
): number => result.enemyProbabilities[id] ?? 0;
const isPossible = (result: SolverResult): boolean =>
  !result.hasContradiction && result.totalPossibleWorlds > 0;
const sum = (values: ReadonlyArray<number>): number =>
  values.reduce((a, b) => a + b, 0);

/** 次の日に進める。仮の出来事が、前の夜の出来事と混ざらないようにする */
const NEXT_DAY: Draft = { type: "DAY_CHANGE" };

/** エンジニアが調べたあとに残る配役の割合の平均。結果は、グノーシア・人間・(バグの)消滅の 3 通り */
function remainingAfterInvestigation(
  result: SolverResult,
  id: string,
): number {
  const gnosia = probability(result, id, "GNOSIA");
  const bug = probability(result, id, "BUG");
  return gnosia ** 2 + bug ** 2 + Math.max(0, 1 - gnosia - bug) ** 2;
}

/**
 * グノーシアが投票で冷凍されず、毎晩襲撃が通ったときに、あと何回夜が来るか。
 * 投票と襲撃で 1 日に 2 人ずつ減り、グノーシアが残りの半分になったところで終わる
 */
export function nightsLeft(
  humans: number,
  gnosia: number,
  isNight: boolean,
): number {
  const gap = (humans - gnosia) / 2;
  return Math.max(1, isNight ? Math.ceil(gap) : Math.floor(gap));
}

export function advise(
  { settings, events, options, aliveIds }: AdviceInput,
  onProgress: OnProgress = () => {},
): AdviceResult {
  const me = options.perspectivePlayerId;
  const role = options.perspectiveRole;
  if (me === undefined || role === undefined) return { status: "no-role" };
  if (!advisesRole(role)) return { status: "nothing" };
  if (!aliveIds.includes(me)) return { status: "dead" };

  let done = 0;
  const solve = (
    base: ReadonlyArray<GameEvent>,
    drafts: ReadonlyArray<Draft>,
    solverOptions: SolverOptions,
  ): SolverResult => {
    const added = drafts.map((draft, i): GameEvent => ({
      ...draft,
      id: `advice-${i}`,
      day: 0,
    }));
    const result = new GnosiaSolver(settings, [...base, ...added])
      .solve(solverOptions);
    done += 1;
    onProgress(done);
    return result;
  };

  const pubEvents = publicEventsOf(events);
  const own = solve(events, [], options);
  const pub = solve(pubEvents, [], {});
  if (!isPossible(own) || !isPossible(pub)) return { status: "broken" };

  const aliveGnosia = Math.max(
    1,
    Math.round(sum(aliveIds.map((id) => probability(own, id, "GNOSIA")))),
  );
  const context: Context = {
    settings,
    me,
    role,
    alive: aliveIds,
    others: aliveIds.filter((id) => id !== me),
    events,
    pubEvents,
    own,
    pub,
    phase: phaseOf(events),
    aliveGnosia,
    nights: nightsLeft(
      aliveIds.length - aliveGnosia,
      aliveGnosia,
      phaseOf(events) === "night",
    ),
    ownAfter: (...drafts) => solve(events, drafts, options),
    pubAfter: (...drafts) => solve(pubEvents, drafts, {}),
    pubIfReal: (claimed, ...drafts) =>
      solve(pubEvents, drafts, { assumedRoles: { [me]: claimed } }),
  };

  const advices: ReadonlyArray<Advice> = role === "GNOSIA"
    ? [adviseTarget(context, "ATTACK"), adviseLie(context)]
    : role === "GUARDIAN_ANGEL"
    ? [adviseTarget(context, "GUARD")]
    : role === "ENGINEER"
    ? [adviseInvestigation(context)]
    : [adviseLie(context)];
  return { status: "ok", role, phase: context.phase, advices };
}

/**
 * だれを襲うか・だれを守るか。
 *
 * 単位は「ありうる配役のうち、消せる割合」にそろえる。
 * - 本物のエンジニア・ドクターが消えると、残りの夜の報告で減るはずだった分が減らなくなる
 * - 消えた人はグノーシアではないと分かるので、その人をグノーシアとする配役が消える (襲う側の損)
 * - バグには襲撃が効かず、1 晩むだになる
 */
function adviseTarget(
  context: Context,
  kind: "ATTACK" | "GUARD",
): TargetAdvice {
  const { own, pub, others, alive, me, nights, aliveGnosia, phase } = context;

  // 1 回の報告で減らせる割合。エンジニアはいちばん情報の多い人を、ドクターはいちばん疑われた人を調べるとする
  const engineerOnce = Math.max(
    0,
    ...alive.map((id) => 1 - remainingAfterInvestigation(pub, id)),
  );
  const mostSuspected = Math.max(
    0,
    ...alive.map((id) => probability(pub, id, "GNOSIA")),
  );
  const doctorOnce = 2 * mostSuspected * (1 - mostSuspected);
  const engineerValue = 1 - (1 - engineerOnce) ** nights;
  const doctorValue = 1 - (1 - doctorOnce) ** nights;

  const isLastNight = phase === "night" &&
    alive.length - 1 - aliveGnosia <= aliveGnosia;

  const items = mergeSame(others.flatMap((id): ReadonlyArray<TargetItem> => {
    const gnosia = probability(own, id, "GNOSIA");
    // 仲間は襲えない
    if (kind === "ATTACK" && gnosia >= 1 - EPSILON) return [];
    const engineer = probability(own, id, "ENGINEER");
    const doctor = probability(own, id, "DOCTOR");
    const bug = probability(own, id, "BUG");
    const publicGnosia = probability(pub, id, "GNOSIA");
    const score = isLastNight
      ? 1 - bug - gnosia
      : engineer * engineerValue + doctor * doctorValue -
        bug * engineerOnce - gnosia -
        (kind === "ATTACK" ? publicGnosia : 0);
    return [{
      playerIds: [id],
      score,
      engineer,
      doctor,
      bug,
      gnosia,
      // 守る側の根拠には使わない
      ...(kind === "ATTACK"
        ? { acFollower: probability(own, id, "AC_FOLLOWER"), publicGnosia }
        : {}),
    }];
  })).toSorted((a, b) => b.score - a.score);

  const team = alive.filter((id) =>
    id === me || probability(own, id, "GNOSIA") >= 1 - EPSILON
  );
  const averageOf = (result: SolverResult) =>
    sum(team.map((id) => suspicion(result, id))) / team.length;
  const before = averageOf(pub);
  return {
    kind,
    items: kind === "GUARD" ? items : items.map((item, i) => {
      if (i >= DETAILED) return item;
      const result = context.pubAfter(NEXT_DAY, {
        type: "DISAPPEARANCE",
        disappearedPlayerIds: item.playerIds.slice(0, 1),
      });
      return isPossible(result)
        ? {
          ...item,
          team: {
            before,
            after: averageOf(result),
            isSelfOnly: team.length === 1,
          },
        }
        : item;
    }),
    engineerValue,
    doctorValue,
    nights,
    isLastNight,
    bugAlive: sum(alive.map((id) => probability(own, id, "BUG"))),
  };
}

/** だれを調べるか。どの結果でも、ありうる配役がよく減る人を選ぶ */
function adviseInvestigation(context: Context): InvestigateAdvice {
  const { own, others, events, me } = context;
  const investigated: ReadonlySet<string> = new Set(
    events.flatMap((ev) =>
      ev.type === "INVESTIGATION" && ev.investigatorId === me
        ? [ev.targetId]
        : []
    ),
  );
  const unknown: Array<InvestigateItem> = [];
  const known: Array<InvestigateAdvice["known"][number]> = [];
  for (const id of others) {
    const gnosia = probability(own, id, "GNOSIA");
    const remaining = remainingAfterInvestigation(own, id);
    if (investigated.has(id) || remaining >= 1 - EPSILON) {
      known.push({
        playerId: id,
        result: gnosia >= 1 - EPSILON ? "GNOSIA" : "HUMAN",
      });
    } else {
      unknown.push({
        playerIds: [id],
        remaining,
        gnosia,
        bug: probability(own, id, "BUG"),
      });
    }
  }
  const items = mergeSame(unknown).toSorted((a, b) =>
    a.remaining - b.remaining || b.gnosia - a.gnosia
  );

  const suspectAfter = (
    { playerIds: [targetId] }: InvestigateItem,
    result: ReportJudgement,
  ): Suspect | undefined => {
    if (targetId === undefined) return undefined;
    const after = context.ownAfter(NEXT_DAY, {
      type: "INVESTIGATION",
      investigatorId: me,
      targetId,
      result,
    });
    if (!isPossible(after)) return undefined;
    const rest = others.filter((id) => id !== targetId);
    const highest = Math.max(
      0,
      ...rest.map((id) => probability(after, id, "GNOSIA")),
    );
    const top = rest.filter((id) =>
      highest - probability(after, id, "GNOSIA") < EPSILON
    );
    const [playerId] = top;
    return playerId === undefined ? undefined : {
      playerId,
      before: probability(own, playerId, "GNOSIA"),
      after: highest,
      count: top.length,
    };
  };
  return {
    kind: "INVESTIGATE",
    items: items.map((item, i) =>
      i < DETAILED
        ? {
          ...item,
          ifHuman: suspectAfter(item, "HUMAN"),
          ifGnosia: item.gnosia > EPSILON
            ? suspectAfter(item, "GNOSIA")
            : undefined,
        }
        : item
    ),
    known,
  };
}

const NONE = { broken: [], omitted: 0 } as const;

/** 本物でありうる名乗り出の代表。まだだれも名乗っていなければ、これから名乗る人を 1 人仮に決める */
function realClaimant(
  { own, others, pubEvents }: Context,
  role: "ENGINEER" | "DOCTOR",
  exceptId?: string,
): { readonly id: string; readonly drafts: ReadonlyArray<Draft> } | undefined {
  const claims = claimedRolesOf(pubEvents);
  const claimants = others.filter((id) => claims[id]?.includes(role));
  const candidates = claimants.length > 0
    ? claimants
    // 名乗り出がほかに無いときは、何も名乗っていない人から選ぶ
    : others.filter((id) => id !== exceptId && claims[id] === undefined);
  const [best] = candidates
    .map((id) => ({ id, value: probability(own, id, role) }))
    .filter(({ value }) => value > EPSILON)
    .sort((a, b) => b.value - a.value);
  return best && {
    id: best.id,
    drafts: claimants.length > 0
      ? []
      : [{ type: "CO", playerId: best.id, claimedRole: role }],
  };
}

/**
 * どう嘘をつくか。守りたい人への疑い (みんなの見方での、敵の確率) が、いちばん小さくなる嘘を選ぶ。
 *
 * 名乗り出は、疑いを増やす代わりに、本物のエンジニアの報告が「本物とは限らない」ものになる。
 * だから、いまの疑いだけでなく、本物に見つかって報告されたときの疑いも、起こりやすさに応じて混ぜる
 */
function adviseLie(context: Context): LieAdvice {
  const { own, pub, me, role, alive, others, pubEvents, settings } = context;
  const goal: LieAdvice["goal"] = role === "GNOSIA"
    ? "TEAM"
    : role === "BUG"
    ? "SELF"
    : "GNOSIA";

  const engineer = settings.roles.hasEngineer
    ? realClaimant(context, "ENGINEER")
    : undefined;
  const doctor = settings.roles.hasDoctor
    ? realClaimant(context, "DOCTOR", engineer?.id)
    : undefined;
  const assumedIds: ReadonlySet<string> = new Set(
    [engineer, doctor].flatMap((rep) =>
      rep && rep.drafts.length > 0 ? [rep.id] : []
    ),
  );

  // 守りたい人と、その重さ。グノーシアは自分と仲間、AC主義者は「グノーシアかもしれない人」、バグは自分だけ
  // 本物として名乗り出ると考えた人は、グノーシアではないので外す
  const wards = alive.filter((id) => !assumedIds.has(id)).flatMap((id) => {
    const weight = goal === "SELF"
      ? Number(id === me)
      : probability(own, id, "GNOSIA");
    return weight > EPSILON ? [{ id, weight }] : [];
  });
  const averageOf = (
    result: Pick<SolverResult, "enemyProbabilities">,
    except?: string,
  ) => {
    const list = wards.filter(({ id }) => id !== except);
    return list.length === 0
      ? 0
      : sum(list.map(({ id, weight }) => weight * suspicion(result, id))) /
        sum(list.map(({ weight }) => weight));
  };

  // 記録にまだ出てこなくて、自分にも同じに見える人どうしは、だれで計算しても同じ結果になる
  const appeared: ReadonlySet<string> = new Set(pubEvents.flatMap(peopleIn));
  const classOf = (id: string): string =>
    id === me || appeared.has(id)
      ? id
      : JSON.stringify(own.roleProbabilities[id]);

  const engineerAlive = sum(
    alive.map((id) => probability(own, id, "ENGINEER")),
  );
  const investigated = engineer
    ? engineerAlive * Math.min(1, context.nights / Math.max(1, others.length))
    : 0;
  const base = {
    kind: "LIE" as const,
    goal,
    selfBefore: suspicion(pub, me),
    nowBefore: averageOf(pub),
    isWeighted: wards.some(({ weight }) => weight < 1 - EPSILON),
    investigated,
    assumed: [
      ...(engineer && engineer.drafts.length > 0 ? ["ENGINEER" as const] : []),
      ...(doctor && doctor.drafts.length > 0 ? ["DOCTOR" as const] : []),
    ],
  };

  const myClaim = claimedRolesOf(pubEvents)[me]?.at(-1);
  if (myClaim === "GUARD_DUTY") {
    return { ...base, stage: "wait", isNext: false, items: [], ...NONE };
  }
  if (myClaim === undefined) {
    // 名乗り出: 何も名乗らないのと、エンジニア・ドクターを騙るのを比べる
    const lies: ReadonlyArray<Lie> = [
      { kind: "SILENT" },
      ...(settings.roles.hasEngineer
        ? [{ kind: "CLAIM", role: "ENGINEER" } as const]
        : []),
      ...(settings.roles.hasDoctor
        ? [{ kind: "CLAIM", role: "DOCTOR" } as const]
        : []),
    ];
    const items = lies.map((lie): LieItem => {
      const drafts: ReadonlyArray<Draft> = [
        ...(engineer?.drafts ?? []),
        ...(doctor?.drafts ?? []),
        ...(lie.kind === "CLAIM"
          ? [{ type: "CO", playerId: me, claimedRole: lie.role } as const]
          : []),
      ];
      const result = context.pubAfter(...drafts);
      const now = averageOf(result);
      // バグは調べられた時点で消えるので、見つかったあとの疑いは考えない
      let caught: number | undefined;
      if (engineer && investigated > EPSILON && goal !== "SELF") {
        const byClass = new Map<string, number>();
        const values = wards.filter(({ id }) => id !== engineer.id).map(
          ({ id, weight }) => {
            const key = classOf(id);
            let value = byClass.get(key);
            if (value === undefined) {
              const after = context.pubAfter(...drafts, NEXT_DAY, {
                type: "INVESTIGATION",
                investigatorId: engineer.id,
                targetId: id,
                result: "GNOSIA",
              });
              value = isPossible(after) ? suspicion(after, id) : 1;
              byClass.set(key, value);
            }
            return { value, weight };
          },
        );
        const total = sum(values.map(({ weight }) => weight));
        if (total > EPSILON) {
          caught = sum(values.map((v) => v.value * v.weight)) / total;
        }
      }
      return {
        lie,
        score: caught === undefined
          ? now
          : now * (1 - investigated) + caught * investigated,
        now,
        self: suspicion(result, me),
        isBroken: isBroken(
          result,
          me,
          lie.kind === "CLAIM" ? lie.role : undefined,
        ),
        claimants: lie.kind === "CLAIM"
          ? 1 + Number(base.assumed.includes(lie.role)) +
            Object.values(claimedRolesOf(pubEvents))
              .filter((claimed) => claimed.includes(lie.role)).length
          : undefined,
        caught,
      };
    });
    return {
      ...base,
      stage: "claim",
      isNext: false,
      // すぐに破綻する嘘は、最後にする
      items: items.toSorted((a, b) =>
        Number(a.isBroken) - Number(b.isBroken) || a.score - b.score
      ),
      ...NONE,
    };
  }

  // 名乗った役職の報告
  const day = currentDayOf(pubEvents);
  const hasReported = pubEvents.some((ev) =>
    ev.day === day &&
    (ev.type === "INVESTIGATION" && ev.investigatorId === me ||
      ev.type === "DOCTOR_REPORT" && ev.reporterId === me)
  );
  const isNext = day < 2 || context.phase === "night" || hasReported;
  const stage = { ...base, assumed: [], role: myClaim, isNext };

  const targetIds = myClaim === "ENGINEER"
    ? reportTargets(context, isNext)
    : (() => {
      const reported: ReadonlySet<string> = new Set(
        pubEvents.flatMap((ev) =>
          ev.type === "DOCTOR_REPORT" && ev.reporterId === me
            ? [ev.targetId]
            : []
        ),
      );
      const lastVote = pubEvents.findLast((ev) => ev.type === "VOTE");
      const targetId = lastVote?.type === "VOTE"
        ? lastVote.frozenPlayerId
        : undefined;
      return targetId === undefined || reported.has(targetId)
        ? []
        : [targetId];
    })();
  if (targetIds.length === 0) return { ...stage, stage: "wait", items: [], ...NONE };

  const doctorAlive = sum(alive.map((id) => probability(own, id, "DOCTOR")));

  type Outcome = Omit<LieItem, "lie">;
  const today = isNext ? [NEXT_DAY] : [];
  const draftsOf = (
    targetId: string,
    report: ReportJudgement,
  ): ReadonlyArray<Draft> => [
    ...today,
    myClaim === "ENGINEER"
      ? {
        type: "INVESTIGATION",
        investigatorId: me,
        targetId,
        result: report,
      }
      : { type: "DOCTOR_REPORT", reporterId: me, targetId, result: report },
  ];
  // 報告で消えるのは「自分が本物なのに、相手の役職が報告と合わない」配役だけ。
  // だから、配役の全部は 1 回だけ数えて、報告ごとには、自分が本物である配役だけを数え直す (十数倍速い)
  const all = isNext ? context.pubAfter(...today) : pub;
  const ifReal = context.pubIfReal(myClaim, ...today);
  const outcomeOf = (targetId: string, report: ReportJudgement): Outcome => {
    const kept = context.pubIfReal(myClaim, ...draftsOf(targetId, report));
    const worlds = all.totalPossibleWorlds - ifReal.totalPossibleWorlds +
      kept.totalPossibleWorlds;
    const result = {
      enemyProbabilities: Object.fromEntries(
        settings.players.map(({ id }) => [
          id,
          worlds === 0 ? 1 : (all.totalPossibleWorlds * suspicion(all, id) -
            ifReal.totalPossibleWorlds * suspicion(ifReal, id) +
            kept.totalPossibleWorlds * suspicion(kept, id)) / worlds,
        ]),
      ),
    };
    const broken = !isPossible(kept);
    const now = averageOf(result);
    const isGnosia = probability(own, targetId, "GNOSIA");
    const wrong = report === "GNOSIA" ? 1 - isGnosia : isGnosia;
    const target = suspicion(result, targetId);
    return {
      score: now,
      now,
      self: suspicion(result, me),
      isBroken: broken,
      wrong,
      target,
    };
  };
  /**
   * 相手が冷凍されて、本物のドクターにちがう結果を出されたときの疑いを混ぜる。
   * 疑われている人ほど冷凍されやすいとする。混ぜる必要がなければ undefined
   */
  const withExposure = (
    targetId: string,
    report: ReportJudgement,
    outcome: Outcome,
  ): Outcome | undefined => {
    const risk = (outcome.wrong ?? 0) * (outcome.target ?? 0) * doctorAlive;
    if (
      !doctor || myClaim === "DOCTOR" || risk < SAME ||
      !alive.includes(targetId) || targetId === doctor.id
    ) return undefined;
    const after = context.pubAfter(
      ...doctor.drafts,
      ...draftsOf(targetId, report),
      { type: "VOTE", frozenPlayerId: targetId },
      {
        type: "DOCTOR_REPORT",
        reporterId: doctor.id,
        targetId,
        result: report === "GNOSIA" ? "HUMAN" : "GNOSIA",
      },
    );
    if (!isPossible(after)) return undefined;
    // 見破られて疑いが減ることは、得に数えない
    const average = Math.max(outcome.now, averageOf(after, targetId));
    return {
      ...outcome,
      exposed: suspicion(after, me),
      score: outcome.now * (1 - risk) + average * risk,
    };
  };

  type Row = Outcome & {
    readonly playerIds: ReadonlyArray<string>;
    readonly report: ReportJudgement;
  };
  const rows = (["HUMAN", "GNOSIA"] as const).flatMap((report) => {
    const byClass = new Map<string, Row>();
    for (const id of targetIds) {
      const key = classOf(id);
      const row = byClass.get(key) ??
        { ...outcomeOf(id, report), playerIds: [], report };
      byClass.set(key, { ...row, playerIds: [...row.playerIds, id] });
    }
    return [...byClass.values()];
  });

  // 見破られたときの計算は、疑いを増やすだけなので、良いほうから順に確かめれば、残りは計算しなくてよい
  const best: Array<Row> = [];
  const checked = new Set<Row>();
  let rest = rows.filter((row) => !row.isBroken);
  while (rest.length > 0 && best.length < REPORTS) {
    const row = rest.reduce((a, b) => b.score < a.score ? b : a);
    rest = rest.filter((x) => x !== row);
    const [targetId] = row.playerIds;
    const exposure = checked.has(row) || targetId === undefined
      ? undefined
      : withExposure(targetId, row.report, row);
    if (exposure) {
      const next = { ...row, ...exposure };
      checked.add(next);
      rest.push(next);
    } else {
      best.push(row);
    }
  }
  const lieOf = (
    { playerIds, report }: Pick<Row, "playerIds" | "report">,
  ) => ({
    kind: "REPORT" as const,
    role: myClaim,
    targetIds: playerIds,
    result: report,
  });
  return {
    ...stage,
    stage: "report",
    items: best.map(({ playerIds, report, ...outcome }): LieItem => ({
      ...outcome,
      lie: lieOf({ playerIds, report }),
    })),
    broken: rows.filter((row) => row.isBroken).map(lieOf),
    omitted: sum(rest.map(({ playerIds }) => playerIds.length)),
  };
}

/** みんなの見方で、名乗った役職が本物である配役が 1 つも残らないか */
function isBroken(
  result: SolverResult,
  me: string,
  claimed: Role | undefined,
): boolean {
  return !isPossible(result) ||
    claimed !== undefined && probability(result, me, claimed) <= EPSILON;
}

/** 偽のエンジニアが、調べたことにできる人。まだ報告していない、その夜に生きていた人 */
function reportTargets(
  { others, pubEvents, me }: Context,
  isNext: boolean,
): ReadonlyArray<string> {
  const reported: ReadonlySet<string> = new Set(
    pubEvents.flatMap((ev) =>
      ev.type === "INVESTIGATION" && ev.investigatorId === me
        ? [ev.targetId]
        : []
    ),
  );
  const lastNight = pubEvents.findLast((ev) => ev.type === "DISAPPEARANCE");
  const vanished = !isNext && lastNight?.type === "DISAPPEARANCE"
    ? lastNight.disappearedPlayerIds
    : [];
  return [...others, ...vanished].filter((id) => !reported.has(id));
}

/** 出来事に出てくる人 */
function peopleIn(ev: GameEvent): ReadonlyArray<string> {
  switch (ev.type) {
    case "CO":
      return ev.partnerPlayerId
        ? [ev.playerId, ev.partnerPlayerId]
        : [ev.playerId];
    case "INVESTIGATION":
      return [ev.investigatorId, ev.targetId];
    case "DOCTOR_REPORT":
      return [ev.reporterId, ev.targetId];
    case "VOTE":
      return [ev.frozenPlayerId];
    case "DISAPPEARANCE":
      return ev.disappearedPlayerIds;
    case "ATTACK":
      return [ev.attackedPlayerId];
    default:
      return [];
  }
}
