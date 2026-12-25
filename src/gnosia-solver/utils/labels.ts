import type { Conclusion } from "../solver/explain.ts";
import {
  type ClaimedRole,
  type PlayerStatus,
  type ReportJudgement,
  ROLE_DEFINITIONS,
} from "../types.ts";
import { t } from "../i18n.ts";

export function conclusionLabel(conclusion: Conclusion): string {
  switch (conclusion.kind) {
    case "ROLE":
      return t(
        `${ROLE_DEFINITIONS[conclusion.role].name}で確定`,
        `Certainly ${ROLE_DEFINITIONS[conclusion.role].name}`,
        `Certe ${ROLE_DEFINITIONS[conclusion.role].name}`,
      );
    case "ENEMY":
      return t("敵で確定", "Certainly an enemy", "Certe malamiko");
    case "NOT_ENEMY":
      return t(
        "人間陣営で確定",
        "Certainly on the human side",
        "Certe sur la homa flanko",
      );
  }
}

/** 狭いところに出す短い結論。「確定」とは書かず、確定しているときにだけ使う */
export function shortConclusionLabel(conclusion: Conclusion): string {
  switch (conclusion.kind) {
    case "ROLE":
      return ROLE_DEFINITIONS[conclusion.role].name;
    case "ENEMY":
      return t("敵", "Enemy", "Malamiko");
    case "NOT_ENEMY":
      return t("人間陣営", "Human side", "Homa flanko");
  }
}

/** 根拠を見る窓の題と、そのボタンの説明 */
export function reasonTitle(name: string, conclusion: Conclusion): string {
  const role = conclusion.kind === "ROLE"
    ? ROLE_DEFINITIONS[conclusion.role].name
    : undefined;
  return t(
    `${name}が${conclusionLabel(conclusion)}している根拠`,
    `Why ${name} must be ${
      role ?? (conclusion.kind === "ENEMY" ? "an enemy" : "on the human side")
    }`,
    `Kial ${name} certe estas ${
      role ?? (conclusion.kind === "ENEMY" ? "malamiko" : "sur la homa flanko")
    }`,
  );
}

/** 確率の表示。決まっていないのに 0% や 100% に見えないようにする */
export function formatPercent(probability: number): string {
  const percent = Math.round(probability * 100);
  if (percent === 0 && probability > 1e-9) return t("1%未満", "<1%", "<1%");
  if (percent === 100 && probability < 1 - 1e-9) return "99%";
  return `${percent}%`;
}

export function statusLabel(status: PlayerStatus): string {
  switch (status) {
    case "ALIVE":
      return t("生存", "Alive", "Vivanta");
    case "FROZEN":
      return t("冷凍", "In cold sleep", "Frostigita");
    case "ATTACKED":
    case "DISAPPEARED":
      return t("消滅", "Disappeared", "Malaperinta");
  }
}

export function dayLabel(day: number): string {
  return t(`${day}日目`, `Day ${day}`, `Tago ${day}`);
}

/** 名乗り出のボタンや、記録する窓の題 */
export function claimLabel(role: ClaimedRole): string {
  const { name } = ROLE_DEFINITIONS[role];
  return t(`${name}CO`, `Claim: ${name}`, `Deklaro: ${name}`);
}

/** エンジニアとドクターの報告の結果 */
export function judgementLabel(result: ReportJudgement): string {
  return result === "GNOSIA"
    ? ROLE_DEFINITIONS.GNOSIA.name
    : t("人間", "Human", "Homo");
}
