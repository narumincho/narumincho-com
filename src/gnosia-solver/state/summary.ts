import type {
  GameEvent,
  GameSettings,
  PlayerStatus,
  Role,
  SolverResult,
} from "../types.ts";
import { getConclusion } from "../solver/explain.ts";
import { GnosiaSolver, type SolverOptions } from "../solver/solver.ts";

type Player = { readonly id: string; readonly name: string };
type Determined = {
  readonly player: Player;
  readonly role: Role | undefined;
};

/** いま分かっていること。それぞれの中は、参加者の並び順 */
export type Summary = {
  readonly alive: number;
  /** グノーシアで確定 */
  readonly gnosia: ReadonlyArray<Player>;
  /** グノーシアではない敵、またはどの敵かが決まっていない敵で確定 */
  readonly enemies: ReadonlyArray<Determined>;
  /** 人間陣営で確定 */
  readonly humans: ReadonlyArray<Determined>;
  /** まだ決まっていない生存者のうち、敵の確率がいちばん高い人たち */
  readonly suspects: ReadonlyArray<Player>;
  readonly suspectProbability: number;
};

/** 表示する百分率が同じなら、同じ確率とみなす */
const percent = (probability: number): number => Math.round(probability * 100);

export function summarize(
  players: ReadonlyArray<Player>,
  statuses: Readonly<Record<string, PlayerStatus>>,
  result: SolverResult,
  perspectiveId: string,
): Summary {
  const isAlive = (id: string) => (statuses[id] ?? "ALIVE") === "ALIVE";
  const gnosia: Array<Player> = [];
  const enemies: Array<Determined> = [];
  const humans: Array<Determined> = [];
  const open: Array<Player> = [];

  for (const player of players) {
    // 見ている本人の役職は、考える前提なので、分かったことには入れない
    if (player.id === perspectiveId) continue;
    const conclusion = getConclusion(result, player.id);
    if (!conclusion) {
      if (isAlive(player.id)) open.push(player);
      continue;
    }
    const role = conclusion.kind === "ROLE" ? conclusion.role : undefined;
    if (role === "GNOSIA") gnosia.push(player);
    else if (
      conclusion.kind === "ENEMY" || role === "AC_FOLLOWER" || role === "BUG"
    ) enemies.push({ player, role });
    else humans.push({ player, role });
  }

  const probabilityOf = (player: Player) =>
    result.enemyProbabilities[player.id] ?? 0;
  const highest = Math.max(0, ...open.map(probabilityOf));
  const suspects = open.filter((p) =>
    percent(probabilityOf(p)) === percent(highest)
  );
  return {
    alive: players.filter((p) => isAlive(p.id)).length,
    gnosia,
    enemies,
    humans,
    // 全員が同じ確率なら、とくに怪しい人はいない
    suspects: highest > 0 && suspects.length < open.length || open.length === 1
      ? suspects
      : [],
    suspectProbability: highest,
  };
}

/**
 * 成り立つ配役がなくなるきっかけになった記録の番号を返す。
 * 記録がなくても成り立たない (設定や視点がおかしい) ときは -1
 *
 * 名乗り出た人が増えると、成り立つ配役が増えることもあるので、
 * 二分探索はせずに、後ろから順に外して確かめる
 */
export function findBreakingIndex(
  settings: GameSettings,
  events: ReadonlyArray<GameEvent>,
  options: SolverOptions,
): number {
  for (let count = events.length - 1; count >= 0; count--) {
    const result = new GnosiaSolver(settings, events.slice(0, count))
      .solve(options);
    if (!result.hasContradiction && result.totalPossibleWorlds > 0) {
      return count;
    }
  }
  return -1;
}
