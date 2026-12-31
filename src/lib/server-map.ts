/** もりのパーティ! (隠れ鬼を開催しているマイクラのサーバー) */
export const MORINO_PARTY_URL = "https://morino.party/";
/** もりのパーティ! の生活サーバー (メイン) の地図 */
export const MAP_ORIGIN = "https://seikatsumain.map.morino.party/";

export interface MapLocation {
  x: number;
  y?: number;
  z: number;
  /** 3 で 1 ブロックが 1 ピクセル。1 増えるごとに 2 倍 (最大 5) */
  zoom?: number;
  dimension?: "minecraft_overworld" | "minecraft_the_nether" | "minecraft_the_end";
}

/** 地図をその座標で開く URL。例: #minecraft_overworld;flat;1351,64,-4694;3 */
export const serverMapUrl = ({ x, y = 64, z, zoom = 4, dimension = "minecraft_overworld" }: MapLocation): string =>
  `${MAP_ORIGIN}#${dimension};flat;${x},${y},${z};${zoom}`;

/**
 * 地上絵の座標の文字列から地点を読む。書き方は 4 通りある。
 * `world x:140 y:80 z:473` (コンマ区切りで複数も), `1751 70 -5337`, `5300,4200`, `-5097//-9767付近`
 */
export const parseCoordinates = (text: string): ReadonlyArray<MapLocation> => {
  const named = [...text.matchAll(/(world(?:_nether|_the_end)?) x:(-?\d+) y:(-?\d+) z:(-?\d+)/g)];
  if (named.length > 0) {
    return named.map(([, world, x, y, z]) => ({
      x: Number(x),
      y: Number(y),
      z: Number(z),
      dimension: world === "world_nether" ? "minecraft_the_nether" : world === "world_the_end" ? "minecraft_the_end" : "minecraft_overworld",
    }));
  }
  const numbers = (text.match(/-?\d+/g) ?? []).map(Number);
  if (numbers.length === 3) return [{ x: numbers[0]!, y: numbers[1]!, z: numbers[2]! }];
  if (numbers.length === 2) return [{ x: numbers[0]!, z: numbers[1]! }];
  return [];
};
