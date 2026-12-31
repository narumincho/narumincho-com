// 観光地紹介の動画の順路を、地図に描く線と、番号を付けた観光地に分ける
import { railwayTracks } from "../data/railway-tracks.ts";
import type { RailStop, RouteStop, SightStop, SightseeingRoute } from "../data/sightseeing-routes.ts";

export interface RouteLine {
  points: [x: number, z: number][];
  /** 引き返すところ。点線にする */
  back: boolean;
}

const railPoints = ({ rail, reverse }: RailStop): RouteLine["points"] => {
  const points = railwayTracks[rail].map(([x, z]): [number, number] => [x, z]);
  return reverse ? points.reverse() : points;
};

/** 線をひと続きごとに分ける。引き返すところは、前の地点からの 1 本にする */
export const routeLines = (stops: ReadonlyArray<RouteStop>): ReadonlyArray<RouteLine> => {
  const lines: RouteLine[] = [];
  let last: [number, number] | undefined;
  let line: RouteLine | undefined;
  for (const stop of stops) {
    if ("offRoute" in stop) continue;
    const points: ReadonlyArray<[number, number]> = "rail" in stop ? railPoints(stop) : [[stop.x, stop.z]];
    if (last && "back" in stop) {
      lines.push({ points: [last, points[0]!], back: true });
      line = undefined;
    }
    if (!line) {
      line = { points: [], back: false };
      lines.push(line);
    }
    line.points.push(...points);
    last = points.at(-1);
  }
  return lines.filter(({ points }) => points.length > 1);
};

/** 動画で紹介した観光地に、前編と後編で通しの番号を付ける */
export const numberSights = (routes: ReadonlyArray<SightseeingRoute>): ReadonlyArray<ReadonlyArray<SightStop & { no: number }>> => {
  let no = 0;
  return routes.map(({ stops }) => stops.filter((stop) => "name" in stop).map((stop) => ({ ...stop, no: ++no })));
};

/** 動画をその時刻から開く URL */
export const videoUrl = (youtube: string, at = 0): string => `https://www.youtube.com/watch?v=${youtube}${at > 0 ? `&t=${at}s` : ""}`;

/** 1:05 のような表記 */
export const timeText = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
