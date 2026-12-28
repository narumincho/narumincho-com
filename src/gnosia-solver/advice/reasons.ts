import {
  type ReportJudgement,
  type Role,
  ROLE_DEFINITIONS,
} from "../types.ts";
import { formatPercent, judgementLabel } from "../utils/labels.ts";
import type {
  InvestigateAdvice,
  InvestigateItem,
  Lie,
  LieAdvice,
  LieItem,
  Suspect,
  TargetAdvice,
  TargetItem,
} from "./advice.ts";
import { t } from "../i18n.ts";

/** おすすめの根拠の文。計算した数から言えることだけを書く */

type NameOf = (id: string) => string;

/** これより小さい確率や変化は、根拠として書かない */
const VISIBLE = 0.01;

const roleName = (role: Role) => ROLE_DEFINITIONS[role].name;
const isSure = (p: number) => p >= 1 - 1e-9;

export function joinNames(ids: ReadonlyArray<string>, nameOf: NameOf): string {
  return ids.map(nameOf).join(t("・", ", ", ", "));
}

const chanceOf = (role: Role, p: number): string =>
  isSure(p)
    ? t(
      `本物の${roleName(role)}です`,
      `This is the real ${roleName(role)}`,
      `Tio estas la vera ${roleName(role)}`,
    )
    : t(
      `本物の${roleName(role)}の確率は${formatPercent(p)}です`,
      `${formatPercent(p)} chance of being the real ${roleName(role)}`,
      `Probablo ${formatPercent(p)} esti la vera ${roleName(role)}`,
    );

const change = (before: number, after: number): string => {
  const [from, to] = [formatPercent(before), formatPercent(after)];
  return from === to
    ? t(`${to}のまま`, `${to} (unchanged)`, `${to} (senŝanĝe)`)
    : `${from} → ${to}`;
};

function abilityReasons(
  item: TargetItem,
  advice: TargetAdvice,
): ReadonlyArray<string> {
  return ([
    ["ENGINEER", item.engineer, advice.engineerValue],
    ["DOCTOR", item.doctor, advice.doctorValue],
  ] as const).flatMap(([role, p, value]) => {
    if (p < VISIBLE) return [];
    const most = formatPercent(value);
    return [
      `${chanceOf(role, p)}${t("。", ". ", ". ")}${
        advice.kind === "ATTACK"
          ? t(
            `残すと、これからの報告で、ありうる配役を最大${most}消されます`,
            `If left alive, their reports could rule out up to ${most} of the possible role assignments`,
            `Se tiu restos, ties raportoj povos forigi ĝis ${most} de la eblaj disdonoj de roloj`,
          )
          : t(
            `消えると、これからの報告で最大${most}消せるはずの配役が、消せなくなります`,
            `If lost, so are reports that could rule out up to ${most} of the possible role assignments`,
            `Se tiu malaperos, perdiĝos raportoj, kiuj povus forigi ĝis ${most} de la eblaj disdonoj de roloj`,
          )
      }`,
    ];
  });
}

export function attackReasons(
  item: TargetItem,
  advice: TargetAdvice,
): ReadonlyArray<string> {
  const { publicGnosia = 0, bug, acFollower = 0, gnosia, team } = item;
  const reasons = [...abilityReasons(item, advice)];
  reasons.push(
    publicGnosia < 1e-9
      ? t(
        "グノーシアではないと、みんなに分かっている人です。消えても、新しい手がかりになりません",
        "Everyone already knows they are not Gnosia, so their disappearance gives no new clue",
        "Ĉiuj jam scias, ke tiu ne estas Gnosia, do la malapero ne donas novan indikon",
      )
      : t(
        `ほかの人から見て、グノーシアの確率が${
          formatPercent(publicGnosia)
        }あります。消えるとその疑いが晴れて、残りの人が疑われます`,
        `To others, there is a ${
          formatPercent(publicGnosia)
        } chance they are Gnosia. Disappearing clears them and shifts suspicion to the rest`,
        `Por la aliaj, la probablo, ke tiu estas Gnosia, estas ${
          formatPercent(publicGnosia)
        }. Malapero senkulpigas tiun kaj movas la suspekton al la ceteraj`,
      ),
  );
  if (team && Math.abs(team.after - team.before) >= VISIBLE) {
    const numbers = change(team.before, team.after);
    reasons.push(
      team.isSelfOnly
        ? t(
          `消えたあとの、自分への疑い: ${numbers}`,
          `Suspicion of you afterwards: ${numbers}`,
          `Suspekto pri vi poste: ${numbers}`,
        )
        : t(
          `消えたあとの、自分と分かっている仲間への疑い (平均): ${numbers}`,
          `Average suspicion of you and your known allies afterwards: ${numbers}`,
          `Meza suspekto pri vi kaj viaj konataj kunuloj poste: ${numbers}`,
        ),
    );
  }
  if (bug >= VISIBLE) {
    reasons.push(
      t(
        `${roleName("BUG")}の確率が${
          formatPercent(bug)
        }あります。襲撃が効かず、1晩むだになります`,
        `${formatPercent(bug)} chance of being the ${
          roleName("BUG")
        }, whom attacks do not affect: a wasted night`,
        `Probablo ${formatPercent(bug)} esti la ${
          roleName("BUG")
        }, kontraŭ kiu atako ne efikas: perdita nokto`,
      ),
    );
  }
  if (acFollower >= VISIBLE) {
    reasons.push(
      t(
        `${roleName("AC_FOLLOWER")}の確率が${
          formatPercent(acFollower)
        }あります。味方を消すことになります (点には入れていません)`,
        `${formatPercent(acFollower)} chance of being the ${
          roleName("AC_FOLLOWER")
        }, who is on your side (not counted in the points)`,
        `Probablo ${formatPercent(acFollower)} esti la ${
          roleName("AC_FOLLOWER")
        }, kiu estas sur via flanko (ne kalkulita en la poentoj)`,
      ),
    );
  }
  if (gnosia >= VISIBLE) {
    reasons.push(
      t(
        `まだ選んでいない仲間の確率が${formatPercent(gnosia)}あります`,
        `${formatPercent(gnosia)} chance of being an ally you have not selected`,
        `Probablo ${formatPercent(gnosia)} esti kunulo, kiun vi ne elektis`,
      ),
    );
  }
  return reasons;
}

export function guardReasons(
  item: TargetItem,
  advice: TargetAdvice,
): ReadonlyArray<string> {
  const { gnosia, bug } = item;
  const reasons = [...abilityReasons(item, advice)];
  if (gnosia < 1e-9 && bug < 1e-9) {
    reasons.push(
      t(
        "グノーシアでもバグでもないと分かっているので、守りがむだになりません",
        "Known to be neither Gnosia nor the Bug, so protecting them is never wasted",
        "Certe nek Gnosia nek la Cimo, do la protekto ne estas vana",
      ),
    );
  }
  if (gnosia >= VISIBLE) {
    reasons.push(
      t(
        `グノーシアの確率が${
          formatPercent(gnosia)
        }あります。グノーシアは襲われないので、守りがむだになります`,
        `${
          formatPercent(gnosia)
        } chance of being Gnosia, who are never attacked: the protection would be wasted`,
        `Probablo ${
          formatPercent(gnosia)
        } esti Gnosia, kiun neniu atakas: la protekto estus vana`,
      ),
    );
  }
  if (bug >= VISIBLE) {
    reasons.push(
      t(
        `バグの確率が${
          formatPercent(bug)
        }あります。バグは襲われても消えないので、守りがむだになります`,
        `${
          formatPercent(bug)
        } chance of being the Bug, whom attacks do not affect: the protection would be wasted`,
        `Probablo ${
          formatPercent(bug)
        } esti la Cimo, kontraŭ kiu atako ne efikas: la protekto estus vana`,
      ),
    );
  }
  return reasons;
}

export function investigateReasons(
  item: InvestigateItem,
  nameOf: NameOf,
): ReadonlyArray<string> {
  const { gnosia, bug, remaining, ifHuman, ifGnosia } = item;
  const human = Math.max(0, 1 - gnosia - bug);
  const outcomes = [
    ...(gnosia > 1e-9
      ? [`${judgementLabel("GNOSIA")} ${formatPercent(gnosia)}`]
      : []),
    ...(human > 1e-9
      ? [`${judgementLabel("HUMAN")} ${formatPercent(human)}`]
      : []),
    ...(bug > 1e-9
      ? [
        t(
          `バグなので消える ${formatPercent(bug)}`,
          `disappears as the Bug ${formatPercent(bug)}`,
          `malaperas kiel la Cimo ${formatPercent(bug)}`,
        ),
      ]
      : []),
  ].join(t("、", ", ", ", "));
  const reasons = [
    t(
      `調べた結果の見込み: ${outcomes}`,
      `Likely results: ${outcomes}`,
      `Atendeblaj rezultoj: ${outcomes}`,
    ),
    t(
      `ありうる配役は、調べると平均で今の${formatPercent(remaining)}に減ります`,
      `On average, the possible role assignments shrink to ${
        formatPercent(remaining)
      } of the current number`,
      `Averaĝe la eblaj disdonoj de roloj malpliiĝas al ${
        formatPercent(remaining)
      } de la nuna nombro`,
    ),
  ];
  const suspectText = (suspect: Suspect | undefined): string | undefined => {
    if (!suspect || Math.abs(suspect.after - suspect.before) < VISIBLE) {
      return undefined;
    }
    const name = nameOf(suspect.playerId);
    const who = suspect.count > 1
      ? t(
        `${name}など${suspect.count}人`,
        `${suspect.count} people such as ${name}`,
        `${suspect.count} personoj, ekzemple ${name}`,
      )
      : name;
    return t(
      `${who}がグノーシアの確率は ${change(suspect.before, suspect.after)}`,
      `chance of Gnosia for ${who}: ${change(suspect.before, suspect.after)}`,
      `probablo de Gnosia por ${who}: ${change(suspect.before, suspect.after)}`,
    );
  };
  const human_ = suspectText(ifHuman);
  if (human_) {
    reasons.push(
      `${t("人間と出たら、", "If human, ", "Se homo, ")}${human_}`,
    );
  }
  const gnosia_ = suspectText(ifGnosia);
  if (gnosia_) {
    reasons.push(
      `${
        t(
          "グノーシアと出たら、投票する相手が決まり、",
          "If Gnosia, you know whom to vote for, and ",
          "Se Gnosia, vi scias, kontraŭ kiu voĉdoni, kaj ",
        )
      }${gnosia_}`,
    );
  }
  return reasons;
}

export function reportText(
  targetIds: ReadonlyArray<string>,
  result: ReportJudgement,
  nameOf: NameOf,
): string {
  const names = joinNames(targetIds, nameOf);
  const judgement = judgementLabel(result);
  return targetIds.length === 1
    ? t(
      `「${names}は${judgement}」と報告する`,
      `Report “${names}: ${judgement}”`,
      `Raporti “${names}: ${judgement}”`,
    )
    : t(
      `次のだれか1人を「${judgement}」と報告する: ${names}`,
      `Report any one of these as “${judgement}”: ${names}`,
      `Raporti iun el ĉi tiuj kiel “${judgement}”: ${names}`,
    );
}

export function lieLabel(lie: Lie, nameOf: NameOf): string {
  switch (lie.kind) {
    case "SILENT":
      return t(
        "何も名乗らない",
        "Claim nothing",
        "Nenion deklari",
      );
    case "CLAIM":
      return t(
        `${roleName(lie.role)}を騙る`,
        `Falsely claim ${roleName(lie.role)}`,
        `False deklari sin ${roleName(lie.role)}`,
      );
    case "REPORT":
      return reportText(lie.targetIds, lie.result, nameOf);
  }
}

export function lieReasons(
  item: LieItem,
  advice: LieAdvice,
): ReadonlyArray<string> {
  const { lie, now, self, caught, wrong, target, exposed, isBroken } = item;
  const { goal } = advice;
  if (isBroken) {
    return [
      t(
        "言った時点で、記録だけから嘘だと決まります",
        "The record alone proves it false at once",
        "La registro mem tuj pruvas, ke ĝi estas falsa",
      ),
    ];
  }
  const reasons: Array<string> = [];
  if (lie.kind === "CLAIM" && item.claimants !== undefined) {
    const { claimants } = item;
    const name = roleName(lie.role);
    reasons.push(
      claimants === 1
        ? t(
          `${name}を名乗る人がほかにいないので、本物だと思われます`,
          `No one else claims ${name}, so the claim looks real`,
          `Neniu alia deklaras sin ${name}, do la deklaro ŝajnas vera`,
        )
        : t(
          `${name}を名乗る人が${claimants}人になり、本物は1人だけです`,
          `${claimants} people will claim ${name}, and only one is real`,
          `${claimants} personoj deklaros sin ${name}, kaj nur unu estas vera`,
        ),
    );
  }
  if (goal === "SELF") {
    const numbers = change(advice.selfBefore, self);
    reasons.push(
      t(
        `自分への疑い: ${numbers}`,
        `Suspicion of you: ${numbers}`,
        `Suspekto pri vi: ${numbers}`,
      ),
    );
  } else {
    const numbers = change(advice.nowBefore, now);
    const selfNumbers = change(advice.selfBefore, self);
    reasons.push(
      goal === "TEAM"
        ? t(
          `自分と仲間への疑い (平均): ${numbers}。自分だけでは ${selfNumbers}`,
          `Average suspicion of you and your allies: ${numbers}; of you alone: ${selfNumbers}`,
          `Meza suspekto pri vi kaj viaj kunuloj: ${numbers}; pri vi sola: ${selfNumbers}`,
        )
        : t(
          `グノーシアかもしれない人への疑い (平均): ${numbers}。自分への疑い: ${selfNumbers}`,
          `Average suspicion of the likely Gnosia: ${numbers}; of you: ${selfNumbers}`,
          `Meza suspekto pri la verŝajnaj Gnosia: ${numbers}; pri vi: ${selfNumbers}`,
        ),
    );
  }
  if (caught !== undefined) {
    const who = goal === "TEAM"
      ? t("自分か仲間", "you or an ally", "vin aŭ kunulon")
      : t("グノーシア", "a Gnosia", "iun Gnosia");
    reasons.push(
      caught >= 1 - VISIBLE
        ? t(
          `本物のエンジニアが${who}を見つけて報告すると、その人は敵だと決まります`,
          `If the real Engineer finds and reports ${who}, that person is proven an enemy`,
          `Se la vera Inĝeniero trovas kaj raportas ${who}, tiu estas pruvita malamiko`,
        )
        : t(
          `本物のエンジニアが${who}を見つけて報告しても、その報告が本物とは言い切れず、疑いは${
            formatPercent(caught)
          }で止まります`,
          `Even if the real Engineer finds and reports ${who}, others cannot be sure the report is real, so suspicion stops at ${
            formatPercent(caught)
          }`,
          `Eĉ se la vera Inĝeniero trovas kaj raportas ${who}, la aliaj ne povas esti certaj pri la raporto, do la suspekto haltas ĉe ${
            formatPercent(caught)
          }`,
        ),
    );
  }
  if (lie.kind === "REPORT" && wrong !== undefined) {
    if (wrong < 1e-9) {
      reasons.push(
        t(
          "本当の結果と同じなので、あとで食い違いません",
          "It matches the truth, so nothing can contradict it later",
          "Ĝi kongruas kun la vero, do nenio poste kontraŭdiros ĝin",
        ),
      );
    } else {
      const chance = isSure(wrong)
        ? t(
          "本当の結果とちがいます",
          "It does not match the truth",
          "Ĝi ne kongruas kun la vero",
        )
        : t(
          `本当の結果とちがう確率が${formatPercent(wrong)}あります`,
          `${formatPercent(wrong)} chance that it does not match the truth`,
          `Probablo ${formatPercent(wrong)}, ke ĝi ne kongruas kun la vero`,
        );
      reasons.push(
        exposed === undefined ? chance : `${chance}${t("。", ". ", ". ")}${
          t(
            `その人が冷凍されて本物のドクターが診ると、自分への疑いは${
              formatPercent(exposed)
            }になります`,
            `If they are put into cold sleep and the real Doctor examines them, suspicion of you becomes ${
              formatPercent(exposed)
            }`,
            `Se oni frostigas tiun kaj la vera Doktoro ekzamenas tiun, la suspekto pri vi fariĝas ${
              formatPercent(exposed)
            }`,
          )
        }`,
      );
    }
    if (target !== undefined && lie.role === "ENGINEER") {
      reasons.push(
        t(
          `報告した相手への疑いは${formatPercent(target)}になります`,
          `Suspicion of the person you report becomes ${formatPercent(target)}`,
          `La suspekto pri la raportito fariĝas ${formatPercent(target)}`,
        ),
      );
    }
  }
  return reasons;
}

/** 一覧の前に出す、この計算の前提 */
export function targetLeads(advice: TargetAdvice): ReadonlyArray<string> {
  const { kind, isLastNight, bugAlive } = advice;
  if (!isLastNight) return [];
  return [
    kind === "ATTACK"
      ? t(
        "今夜1人消えると、グノーシアが残りの半分になります。襲撃が効く確率だけで並べます。",
        "If one person disappears tonight, the Gnosia become half of those left. Ordered only by the chance that the attack works.",
        "Se unu persono malaperos ĉi-nokte, la Gnosia fariĝos duono de la restantoj. Ordigita nur laŭ la probablo, ke la atako efikos.",
      )
      : t(
        "今夜1人消えると、グノーシアが残りの半分になります。襲撃が効く確率だけで並べます。だれが狙われるかは、記録からは分かりません。",
        "If one person disappears tonight, the Gnosia become half of those left. Ordered only by the chance that an attack would work. The record cannot tell who will be attacked.",
        "Se unu persono malaperos ĉi-nokte, la Gnosia fariĝos duono de la restantoj. Ordigita nur laŭ la probablo, ke atako efikus. La registro ne povas diri, kiu estos atakata.",
      ),
    ...(bugAlive >= VISIBLE
      ? [
        t(
          `バグが生きている確率が${
            formatPercent(bugAlive)
          }あります。生きたまま終わると、バグの勝ちです。`,
          `${
            formatPercent(bugAlive)
          } chance that the Bug is alive. If the game ends that way, the Bug wins.`,
          `Probablo ${
            formatPercent(bugAlive)
          }, ke la Cimo vivas. Se la ludo tiel finiĝos, la Cimo venkos.`,
        ),
      ]
      : []),
  ];
}

export function knownText(
  { known }: InvestigateAdvice,
  nameOf: NameOf,
): string | undefined {
  if (known.length === 0) return undefined;
  const list = known.map(({ playerId, result }) =>
    `${nameOf(playerId)} (${judgementLabel(result)})`
  ).join(t("、", ", ", ", "));
  return t(
    `調べなくても結果が分かっている人: ${list}`,
    `Results already known without investigating: ${list}`,
    `Rezultoj jam konataj sen esploro: ${list}`,
  );
}

export function lieLeads(advice: LieAdvice): ReadonlyArray<string> {
  const { goal, stage, role, isNext, investigated, assumed } = advice;
  if (stage === "wait") {
    return [
      role === "DOCTOR"
        ? t(
          "次に冷凍される人が決まると、報告のおすすめが出ます。",
          "Once the next person is put into cold sleep, advice on what to report appears.",
          "Kiam la sekva persono estos frostigita, aperos konsilo pri la raporto.",
        )
        : t(
          "いま報告できることがありません。",
          "There is nothing to report now.",
          "Nun estas nenio por raporti.",
        ),
    ];
  }
  const leads = [
    goal === "TEAM"
      ? t(
        "自分と仲間が疑われにくい順です。「疑い」は、みんなに見えている記録だけから数えた、敵である確率です。",
        "Ordered by how little you and your allies are suspected. “Suspicion” is the chance of being an enemy, counted only from what everyone can see.",
        "Ordigita laŭ tio, kiom malmulte vi kaj viaj kunuloj estas suspektataj. “Suspekto” estas la probablo esti malamiko, kalkulita nur el tio, kion ĉiuj vidas.",
      )
      : goal === "SELF"
      ? t(
        "自分が疑われにくい順です。「疑い」は、みんなに見えている記録だけから数えた、敵である確率です。バグは調べられると消えるので、疑われないことだけを考えます。",
        "Ordered by how little you are suspected. “Suspicion” is the chance of being an enemy, counted only from what everyone can see. The Bug disappears when investigated, so only avoiding suspicion counts.",
        "Ordigita laŭ tio, kiom malmulte vi estas suspektata. “Suspekto” estas la probablo esti malamiko, kalkulita nur el tio, kion ĉiuj vidas. La Cimo malaperas, kiam oni esploras ĝin, do gravas nur eviti suspekton.",
      )
      : t(
        "グノーシアかもしれない人が疑われにくい順です。AC主義者はだれがグノーシアかを知らないので、その確率で重みを付けています。「疑い」は、みんなに見えている記録だけから数えた、敵である確率です。",
        "Ordered by how little the likely Gnosia are suspected. The AC Follower does not know who they are, so each person is weighted by that chance. “Suspicion” is the chance of being an enemy, counted only from what everyone can see.",
        "Ordigita laŭ tio, kiom malmulte la verŝajnaj Gnosia estas suspektataj. La AC-ano ne scias, kiuj ili estas, do ĉiu persono pezas laŭ tiu probablo. “Suspekto” estas la probablo esti malamiko, kalkulita nur el tio, kion ĉiuj vidas.",
      ),
  ];
  if (goal === "TEAM" && advice.isWeighted) {
    leads.push(
      t(
        "まだ選んでいない仲間は、グノーシアの確率で重みを付けて、平均に入れています。",
        "Allies you have not selected are included in the average, weighted by their chance of being Gnosia.",
        "Kunuloj, kiujn vi ne elektis, estas en la mezumo, pezigitaj laŭ la probablo esti Gnosia.",
      ),
    );
  }
  if (stage === "claim" && goal !== "SELF" && investigated >= VISIBLE) {
    leads.push(
      t(
        `これからの夜に、本物のエンジニアに1人が調べられる見込みを${
          formatPercent(investigated)
        }として、見つかったときの疑いも混ぜています。`,
        `Suspicion after being found is mixed in too, taking ${
          formatPercent(investigated)
        } as the chance that the real Engineer investigates a given person in the nights to come.`,
        `Ankaŭ la suspekto post trovo estas enkalkulita, kun ${
          formatPercent(investigated)
        } kiel la probablo, ke la vera Inĝeniero esploros difinitan personon en la venontaj noktoj.`,
      ),
    );
  }
  if (stage === "claim" && assumed.length > 0) {
    const names = assumed.map(roleName).join(t("と", " and ", " kaj "));
    leads.push(
      t(
        `まだ名乗り出ていない${names}は、これから本物が名乗り出るものとして数えています。`,
        `Nobody has claimed ${names} yet; the real one is assumed to come forward.`,
        `Ankoraŭ neniu deklaris sin ${names}; oni supozas, ke la vera deklaros sin.`,
      ),
    );
  }
  if (
    stage === "report" && advice.items.some((item) => item.exposed !== undefined)
  ) {
    leads.push(
      t(
        "名前の横の「疑い」には、報告した相手が冷凍されて、本物のドクターに嘘を見破られる見込みも混ぜています。",
        "The “suspicion” beside each name also mixes in the chance that the person you report is put into cold sleep and the real Doctor exposes the lie.",
        "La “suspekto” apud ĉiu nomo enkalkulas ankaŭ la probablon, ke la raportito estos frostigita kaj la vera Doktoro malkovros la mensogon.",
      ),
    );
  }
  if (stage === "report" && isNext) {
    leads.push(
      t(
        "いまの記録のまま次の朝になったとして、報告を比べています。",
        "Reports are compared as if the next morning came with the record as it is.",
        "La raportoj estas komparataj, kvazaŭ la sekva mateno venus kun la nuna registro.",
      ),
    );
  }
  return leads;
}
