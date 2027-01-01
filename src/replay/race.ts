// 頂上をめざす競争での、各プレイヤーの時間。登り始めてから数えて、着いたら止める
import type { ReplayData, ReplayPlayer, Shot } from "./data.ts";

const TPS = 20;

export interface Lap {
  /** 登り始めてからの秒数 */
  seconds: number;
  /** 着いたあとの賞金 */
  prize?: number;
}

/** players と同じ並び。記録のない人は undefined、登り始める前と、競争が終わったあとも undefined になる。競争でない回では undefined */
export const lapsOf = (data: Pick<ReplayData, "arrivals" | "games" | "rows"> & { readonly players: ReadonlyArray<Pick<ReplayPlayer, "name">> }): ReadonlyArray<(t: number) => Lap | undefined> | undefined => {
  if (!data.arrivals) return undefined;
  const end = data.games[0]!.end;
  return data.players.map(({ name }) => {
    const row = data.rows.find((r) => r.name === name);
    const span = row?.spans.find((s) => s[2] === "climb");
    return (t) => {
      if (!span || t < span[0] || t >= end) return undefined;
      const seconds = Math.floor((Math.min(t, span[1]) - span[0]) / TPS);
      return t >= span[1] && row!.prize !== undefined ? { seconds, prize: row!.prize } : { seconds };
    };
  });
};

/** そのカットで、その時刻に写している人 */
export const castAt = (shot: Pick<Shot, "cast" | "casts">, t: number): ReadonlyArray<number> => shot.casts?.findLast(([at]) => t >= at)?.[1] ?? shot.cast ?? [];
