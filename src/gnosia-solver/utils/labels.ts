import type { Conclusion } from "../solver/explain.ts";
import { type PlayerStatus, ROLE_DEFINITIONS } from "../types.ts";

export function conclusionLabel(conclusion: Conclusion): string {
  switch (conclusion.kind) {
    case "ROLE":
      return `${ROLE_DEFINITIONS[conclusion.role].name}で確定`;
    case "ENEMY":
      return "敵で確定";
    case "NOT_ENEMY":
      return "人間陣営で確定";
  }
}

/** 確率の表示。決まっていないのに 0% や 100% に見えないようにする */
export function formatPercent(probability: number): string {
  const percent = Math.round(probability * 100);
  if (percent === 0 && probability > 1e-9) return "1%未満";
  if (percent === 100 && probability < 1 - 1e-9) return "99%";
  return `${percent}%`;
}

export function statusLabel(status: PlayerStatus): string {
  switch (status) {
    case "ALIVE":
      return "生存";
    case "FROZEN":
      return "冷凍";
    case "ATTACKED":
    case "DISAPPEARED":
      return "消滅";
  }
}
