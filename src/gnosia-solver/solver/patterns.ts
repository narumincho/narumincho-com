import {
  ALL_ROLES,
  type GameEvent,
  type GameSettings,
  type Role,
  ROLE_DEFINITIONS,
  type SolverPattern,
} from "../types.ts";
import { GnosiaSolver, type SolverOptions } from "./solver.ts";
import type { Conclusion } from "./explain.ts";
import { t } from "../i18n.ts";

const EPSILON = 1e-9;

/** CO者1人がそのパターンでどうなっているか */
export type PatternCOPlayer = {
  readonly playerId: string;
  readonly claimedRole: Role;
  // 本物なら true
  readonly isReal: boolean;
  // このパターンで取りうる役職 (本物なら claimedRole のみ)
  readonly roles: ReadonlyArray<Role>;
};

/** CO者のそれぞれが本物か偽物かの組み合わせ1つ分 */
export type PatternCase = {
  readonly coPlayers: ReadonlyArray<PatternCOPlayer>;
  readonly worlds: number;
  // CO者以外で、このパターンだと役職が確定する人物 (乗員を除く)
  readonly definite: ReadonlyArray<{
    readonly playerId: string;
    readonly role: Role;
  }>;
  // このパターンで対象人物が取りうる役職
  readonly targetRoles: ReadonlyArray<Role>;
  // このパターンで結論が成り立つ理由
  readonly reasons: ReadonlyArray<string>;
};

export type PatternExplanation = {
  readonly cases: ReadonlyArray<PatternCase>;
};

type GroupStats = {
  readonly worlds: number;
  readonly prob: (playerId: string, role: Role) => number;
};

/** 役職をCOした人物と、COした役職 (場合分けの軸) */
function getCOClaims(
  events: ReadonlyArray<GameEvent>,
): ReadonlyMap<string, Role> {
  const claims = new Map<string, Role>();
  for (const ev of events) {
    if (ev.type !== "CO") continue;
    claims.set(ev.playerId, ev.claimedRole);
    if (ev.partnerPlayerId) claims.set(ev.partnerPlayerId, ev.claimedRole);
  }
  return claims;
}

function roleCount(settings: GameSettings, role: Role): number {
  const r = settings.roles;
  switch (role) {
    case "GNOSIA":
      return r.gnosiaCount;
    case "ENGINEER":
      return r.hasEngineer ? 1 : 0;
    case "DOCTOR":
      return r.hasDoctor ? 1 : 0;
    case "GUARDIAN_ANGEL":
      return r.hasGuardianAngel ? 1 : 0;
    case "GUARD_DUTY":
      return r.hasGuardDuty ? 2 : 0;
    case "AC_FOLLOWER":
      return r.hasACFollower ? 1 : 0;
    case "BUG":
      return r.hasBug ? 1 : 0;
    case "CREW":
      return 0;
  }
}

function mergeStats(patterns: ReadonlyArray<SolverPattern>): GroupStats {
  const worlds = patterns.reduce((sum, p) => sum + p.worlds, 0);
  return {
    worlds,
    prob: (playerId, role) =>
      patterns.reduce(
        (sum, p) =>
          sum + (p.roleProbabilities[playerId]?.[role] ?? 0) * p.worlds,
        0,
      ) / worlds,
  };
}

/**
 * 確定結論を「CO者のうち誰が本物か」で場合分けして、
 * それぞれの場合で結論が成り立つ理由を求める。
 */
export function explainByPatterns(
  settings: GameSettings,
  events: ReadonlyArray<GameEvent>,
  options: SolverOptions,
  playerId: string,
  conclusion: Conclusion,
): PatternExplanation | undefined {
  const claims = getCOClaims(events);
  const coIds = [...claims.keys()];
  const result = new GnosiaSolver(settings, events).solve({
    ...options,
    patternPlayerIds: coIds,
  });
  if (result.hasContradiction || result.totalPossibleWorlds === 0) {
    return undefined;
  }
  const patterns = result.patterns;
  if (!patterns || patterns.length === 0) return undefined;

  // 本物/偽物の組み合わせでまとめる
  const groups = new Map<string, Array<SolverPattern>>();
  for (const p of patterns) {
    const key = coIds.map((id) => p.assignment[id] === claims.get(id) ? 1 : 0)
      .join("");
    const list = groups.get(key) ?? [];
    list.push(p);
    groups.set(key, list);
  }

  const nameOf = (id: string) =>
    settings.players.find((p) => p.id === id)?.name ?? id;

  const cases = [...groups.values()].map((group): PatternCase => {
    const stats = mergeStats(group);
    const coPlayers = coIds.map((id): PatternCOPlayer => {
      const claimedRole = claims.get(id) ?? "CREW";
      const roles = ALL_ROLES.filter((r) => stats.prob(id, r) > EPSILON);
      return {
        playerId: id,
        claimedRole,
        isReal: roles.length === 1 && roles[0] === claimedRole,
        roles,
      };
    });
    const definite = settings.players.flatMap((p) => {
      if (claims.has(p.id)) return [];
      const role = ALL_ROLES.find((r) => stats.prob(p.id, r) >= 1 - EPSILON);
      return role && role !== "CREW" ? [{ playerId: p.id, role }] : [];
    });
    const targetRoles = ALL_ROLES.filter((r) =>
      stats.prob(playerId, r) > EPSILON
    );
    return {
      coPlayers,
      worlds: stats.worlds,
      definite,
      targetRoles,
      reasons: buildReasons(
        settings,
        events,
        stats,
        claims,
        playerId,
        conclusion,
        nameOf,
      ),
    };
  }).sort((a, b) => b.worlds - a.worlds);

  return { cases };
}

function buildReasons(
  settings: GameSettings,
  events: ReadonlyArray<GameEvent>,
  stats: GroupStats,
  claims: ReadonlyMap<string, Role>,
  target: string,
  conclusion: Conclusion,
  nameOf: (id: string) => string,
): ReadonlyArray<string> {
  const who = nameOf(target);
  const isSure = (id: string, role: Role) =>
    stats.prob(id, role) >= 1 - EPSILON;
  const realEngineerJudges = (judgement: "HUMAN" | "GNOSIA") =>
    events.flatMap((ev) =>
      ev.type === "INVESTIGATION" && ev.targetId === target &&
        ev.result === judgement && isSure(ev.investigatorId, "ENGINEER")
        ? [ev.investigatorId]
        : []
    );
  const realDoctorJudges = (judgement: "HUMAN" | "GNOSIA") =>
    events.flatMap((ev) =>
      ev.type === "DOCTOR_REPORT" && ev.targetId === target &&
        ev.result === judgement && isSure(ev.reporterId, "DOCTOR")
        ? [ev.reporterId]
        : []
    );
  const disappeared = events.some((ev) =>
    ev.type === "DISAPPEARANCE" && ev.disappearedPlayerIds.includes(target)
  );

  /** その役職の枠が対象以外で埋まっていることの説明 */
  const slotFilled = (role: Role): string | undefined => {
    const count = roleCount(settings, role);
    if (count === 0) return undefined;
    const name = ROLE_DEFINITIONS[role].name;
    const sure: Array<string> = [];
    const maybe: Array<string> = [];
    for (const p of settings.players) {
      if (p.id === target) continue;
      const pr = stats.prob(p.id, role);
      if (pr >= 1 - EPSILON) sure.push(nameOf(p.id));
      else if (pr > EPSILON) maybe.push(nameOf(p.id));
    }
    if (sure.length >= count) {
      const list = sure.join(t("・", ", ", ", "));
      return t(
        `${name}枠 (${count}人) は ${list} で埋まっている`,
        `all ${name} slots (${count}) are taken by ${list}`,
        `ĉiuj lokoj por ${name} (${count}) estas okupitaj de ${list}`,
      );
    }
    if (maybe.length > 0 && maybe.length <= 4) {
      const rest = count - sure.length;
      const list = maybe.join(t("・", ", ", ", "));
      const fixed = sure.join(t("・", ", ", ", "));
      return t(
        `${name}枠 (${count}人) は ${
          fixed && `${fixed} と `
        }${list} のうち${rest}人 で埋まっている`,
        `all ${name} slots (${count}) are taken by ${
          fixed && `${fixed} and `
        }${rest} of ${list}`,
        `ĉiuj lokoj por ${name} (${count}) estas okupitaj de ${
          fixed && `${fixed} kaj `
        }${rest} el ${list}`,
      );
    }
    return undefined;
  };

  const slotReason = (slot: string, name: string): string =>
    t(
      `${slot} → ${who} は${name}ではない`,
      `${slot.charAt(0).toUpperCase()}${slot.slice(1)} → ${who} is not ${name}`,
      `${slot.charAt(0).toUpperCase()}${
        slot.slice(1)
      } → ${who} ne estas ${name}`,
    );

  /** 対象がその敵役職ではない理由 */
  const notRole = (role: Role): string => {
    const name = ROLE_DEFINITIONS[role].name;
    if (role === "GNOSIA") {
      for (const e of realEngineerJudges("HUMAN")) {
        return t(
          `本物のエンジニア ${
            nameOf(e)
          } が ${who} を人間と判定 → グノーシアではない`,
          `The real Engineer, ${nameOf(e)}, found ${who} human → not Gnosia`,
          `La vera Inĝeniero, ${
            nameOf(e)
          }, trovis, ke ${who} estas homo → ne Gnosia`,
        );
      }
      for (const d of realDoctorJudges("HUMAN")) {
        return t(
          `本物のドクター ${
            nameOf(d)
          } が ${who} を人間と判定 → グノーシアではない`,
          `The real Doctor, ${nameOf(d)}, found ${who} human → not Gnosia`,
          `La vera Doktoro, ${
            nameOf(d)
          }, trovis, ke ${who} estas homo → ne Gnosia`,
        );
      }
      if (disappeared) {
        return t(
          `${who} は消滅した → グノーシアではない`,
          `${who} disappeared → not Gnosia`,
          `${who} malaperis → ne Gnosia`,
        );
      }
    }
    const slot = slotFilled(role);
    if (slot) return slotReason(slot, name);
    return t(
      `このパターンの他の制約から ${who} は${name}ではない`,
      `From the other constraints of this case, ${who} is not ${name}`,
      `Pro la aliaj limigoj de ĉi tiu kazo, ${who} ne estas ${name}`,
    );
  };

  const claimed = claims.get(target);
  const realCOReason = (): string | undefined => {
    if (claimed === undefined || !isSure(target, claimed)) return undefined;
    const { name } = ROLE_DEFINITIONS[claimed];
    return t(
      `このパターンでは ${who} が本物の${name}`,
      `In this case, ${who} is the real ${name}`,
      `En ĉi tiu kazo, ${who} estas vera ${name}`,
    );
  };
  const fakeCOReason = (): string | undefined => {
    if (claimed === undefined || stats.prob(target, claimed) > EPSILON) {
      return undefined;
    }
    const { name } = ROLE_DEFINITIONS[claimed];
    return t(
      `${who} は${name}COしているが偽物 → 嘘のCOをするのは敵陣営だけ`,
      `${who} claimed ${name} but is fake → only enemies make false claims`,
      `${who} deklaris sin ${name}, sed estas falsa → nur malamikoj faras falsajn deklarojn`,
    );
  };
  const blackReasons = (): ReadonlyArray<string> => [
    ...realEngineerJudges("GNOSIA").map((e) =>
      t(
        `本物のエンジニア ${nameOf(e)} が ${who} をグノーシアと判定`,
        `The real Engineer, ${nameOf(e)}, found ${who} to be Gnosia`,
        `La vera Inĝeniero, ${nameOf(e)}, trovis, ke ${who} estas Gnosia`,
      )
    ),
    ...realDoctorJudges("GNOSIA").map((d) =>
      t(
        `本物のドクター ${nameOf(d)} が ${who} をグノーシアと判定`,
        `The real Doctor, ${nameOf(d)}, found ${who} to be Gnosia`,
        `La vera Doktoro, ${nameOf(d)}, trovis, ke ${who} estas Gnosia`,
      )
    ),
  ];
  const enemyRoles: ReadonlyArray<Role> = ["GNOSIA", "AC_FOLLOWER", "BUG"];
  const notEnemyReasons = (): ReadonlyArray<string> => {
    const real = realCOReason();
    if (real) return [real];
    return enemyRoles.filter((r) => roleCount(settings, r) > 0).map(notRole);
  };

  switch (conclusion.kind) {
    case "NOT_ENEMY":
      return notEnemyReasons();
    case "ENEMY": {
      const reasons = [...blackReasons()];
      const fake = fakeCOReason();
      if (fake) reasons.push(fake);
      return reasons.length > 0 ? reasons : [t(
        `このパターンの他の制約から ${who} は敵陣営`,
        `From the other constraints of this case, ${who} is an enemy`,
        `Pro la aliaj limigoj de ĉi tiu kazo, ${who} estas malamiko`,
      )];
    }
    case "ROLE": {
      const role = conclusion.role;
      const name = ROLE_DEFINITIONS[role].name;
      if (role === "GNOSIA") {
        const reasons = [...blackReasons()];
        if (reasons.length === 0) {
          const fake = fakeCOReason();
          if (fake) reasons.push(fake);
          for (const r of ["AC_FOLLOWER", "BUG"] as const) {
            if (roleCount(settings, r) > 0) reasons.push(notRole(r));
          }
        }
        return reasons.length > 0 ? reasons : [t(
          `このパターンの他の制約から ${who} はグノーシア`,
          `From the other constraints of this case, ${who} is Gnosia`,
          `Pro la aliaj limigoj de ĉi tiu kazo, ${who} estas Gnosia`,
        )];
      }
      if (role === "AC_FOLLOWER" || role === "BUG") {
        const reasons: Array<string> = [];
        const fake = fakeCOReason();
        if (fake) reasons.push(fake);
        if (role === "AC_FOLLOWER") reasons.push(notRole("GNOSIA"));
        return reasons;
      }
      if (claimed === role) {
        // COした役職で確定している場合は「偽物 (敵陣営) ではありえない」ことが理由
        const coCount = [...claims.values()].filter((r) => r === role).length;
        if (role === "GUARD_DUTY") {
          return [
            t(
              `${name}になれるのは${name}COした人だけ → ${name}枠 (${
                roleCount(settings, role)
              }人) はCOした${coCount}人で埋まる`,
              `Only those who claimed ${name} can have it → the ${coCount} claimants take all ${name} slots (${
                roleCount(settings, role)
              })`,
              `Nur tiuj, kiuj deklaris sin ${name}, povas esti tio → la ${coCount} deklarintoj okupas ĉiujn lokojn (${
                roleCount(settings, role)
              })`,
            ),
          ];
        }
        if (
          !settings.allowHiddenRoles && coCount <= roleCount(settings, role)
        ) {
          return [
            t(
              `${name}をCOしたのは ${who} だけで、潜伏なしの設定なので本物`,
              `Only ${who} claimed ${name}, and in these settings the real one never stays silent, so the claim is real`,
              `Nur ${who} deklaris sin ${name}, kaj laŭ ĉi tiuj agordoj la vera ĉiam deklaras sin, do la deklaro estas vera`,
            ),
          ];
        }
        return [
          t(
            `${who} は${name}COしている → 敵陣営でなければ本物`,
            `${who} claimed ${name} → the claim is real unless they are an enemy`,
            `${who} deklaris sin ${name} → la deklaro estas vera, se tiu ne estas malamiko`,
          ),
          ...enemyRoles.filter((r) => roleCount(settings, r) > 0).map(notRole),
        ];
      }
      const real = realCOReason();
      if (real) return [real];
      const reasons = [...notEnemyReasons()];
      const others =
        (ALL_ROLES.filter((r) =>
          r !== role && r !== "CREW" && !enemyRoles.includes(r)
        )).flatMap((r) => {
          const s = slotFilled(r);
          return s ? [slotReason(s, ROLE_DEFINITIONS[r].name)] : [];
        });
      reasons.push(...others);
      if (reasons.length === 0) {
        reasons.push(t(
          `このパターンの他の制約から ${who} は${name}`,
          `From the other constraints of this case, ${who} is ${name}`,
          `Pro la aliaj limigoj de ĉi tiu kazo, ${who} estas ${name}`,
        ));
      }
      return reasons;
    }
  }
}
