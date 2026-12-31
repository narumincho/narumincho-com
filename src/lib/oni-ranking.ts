// 隠れ鬼のうまさのポイント。ページに出す途中式を手で計算しても同じ答えになるように、
// 途中の数も、表示する桁で丸めてから次の計算に使う
import data from "../data/kakure-oni-games.json" with { type: "json" };

export interface OniGame {
  no: number;
  /** 1 つの回に 2 ゲームあるときの名前 */
  label?: string;
  /** 長さ [秒] */
  length: number;
  /** いた時間 [秒]。exits は途中で抜けていた時間 */
  players: ReadonlyArray<{ uuid?: string; name: string; from: number; to: number; exits?: ReadonlyArray<ReadonlyArray<number>> }>;
  /** 鬼だった時間 [誰, から, まで] */
  oni: ReadonlyArray<ReadonlyArray<number>>;
  /** 鬼の交代 [時刻, 捕まえた人, 捕まった人] */
  catches: ReadonlyArray<ReadonlyArray<number>>;
}

const games: ReadonlyArray<OniGame> = data.games;
export const ONI_GAMES = games;
export const SKIPPED_ROUNDS: ReadonlyArray<{ no: number; reason: string }> = data.skipped;

/** 参加が少ない人の点が運で大きく動かないように足す、平均どおりの回数 */
export const PRIOR = 10;
/** ランキングに載せる、最低の参加回数 */
export const MIN_ROUNDS = 5;

const round = (value: number, digits: number): number => Math.round(value * 10 ** digits) / 10 ** digits;

/** 捕まった瞬間に、逃げていた人 (捕まった本人を含む) */
export const runnersAt = (game: OniGame, [time, by, who]: ReadonlyArray<number>): ReadonlyArray<number> =>
  game.players.flatMap((player, i) => {
    if (i === who) return [i];
    const here = player.from <= time! && time! <= player.to && !player.exits?.some(([a, b]) => a! <= time! && time! < b!);
    const oni = i === by || game.oni.some(([p, a, b]) => p === i && a! < time! && time! < b!);
    return here && !oni ? [i] : [];
  });

/** そのゲームで、鬼が 1 人捕まえるまでにかかった平均の時間 [秒] */
export const secondsPerCatch = (game: OniGame): number =>
  round(game.oni.reduce((sum, [, a, b]) => sum + b! - a!, 0) / game.catches.length, 1);

export interface GameScore {
  game: OniGame;
  /** 捕まった回数と、その予想 */
  caught: number;
  expectedCaught: number;
  /** 捕まえた人数と、その予想 */
  catches: number;
  expectedCatches: number;
  /** 鬼だった時間 [秒] */
  oniSeconds: number;
  secondsPerCatch: number;
}

/** 1 ゲームの、参加者ごとの数 (game.players と同じ順) */
export const scoreGame = (game: OniGame): ReadonlyArray<GameScore> => {
  const perCatch = secondsPerCatch(game);
  const runners = game.catches.map((c) => runnersAt(game, c));
  return game.players.map((_, i) => {
    const oniSeconds = game.oni.reduce((sum, [p, a, b]) => (p === i ? sum + b! - a! : sum), 0);
    return {
      game,
      caught: game.catches.filter(([, , who]) => who === i).length,
      expectedCaught: round(runners.reduce((sum, r) => (r.includes(i) ? sum + 1 / r.length : sum), 0), 2),
      catches: game.catches.filter(([, by]) => by === i).length,
      expectedCatches: round(oniSeconds / perCatch, 2),
      oniSeconds,
      secondsPerCatch: perCatch,
    };
  });
};

export interface OniScore {
  uuid: string;
  /** 数えた回数 (1 つの回に 2 ゲームあっても 1 回) */
  rounds: number;
  games: ReadonlyArray<GameScore>;
  caught: number;
  expectedCaught: number;
  catches: number;
  expectedCatches: number;
  /** 平均を 100 とするポイント */
  runner: number;
  oni: number;
  total: number;
}

const scoreOf = (uuid: string, list: ReadonlyArray<GameScore>): OniScore => {
  const sum = (key: "caught" | "expectedCaught" | "catches" | "expectedCatches") => round(list.reduce((s, g) => s + g[key], 0), 2);
  const [caught, expectedCaught, catches, expectedCatches] = [sum("caught"), sum("expectedCaught"), sum("catches"), sum("expectedCatches")];
  const runner = round(((expectedCaught + PRIOR) / (caught + PRIOR)) * 100, 1);
  const oni = round(((catches + PRIOR) / (expectedCatches + PRIOR)) * 100, 1);
  return {
    uuid,
    rounds: new Set(list.map((g) => g.game.no)).size,
    games: list,
    caught,
    expectedCaught,
    catches,
    expectedCatches,
    runner,
    oni,
    // 10 倍した整数で計算して、四捨五入の境目がずれないようにする
    total: Math.round((Math.round(runner * 10) + Math.round(oni * 10)) / 2) / 10,
  };
};

/** 総合ポイントの高い順。minecraft-users.json にいない人は含まない */
export const oniRanking = (): ReadonlyArray<OniScore> => {
  const byPlayer = Map.groupBy(
    games.flatMap((game) => scoreGame(game).map((score, i) => ({ uuid: game.players[i]!.uuid, score }))),
    ({ uuid }) => uuid,
  );
  return [...byPlayer]
    .flatMap(([uuid, list]) => (uuid ? [scoreOf(uuid, list.map(({ score }) => score))] : []))
    .filter(({ rounds }) => rounds >= MIN_ROUNDS)
    .sort((a, b) => b.total - a.total || b.rounds - a.rounds);
};
