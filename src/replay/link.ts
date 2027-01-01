// リプレイの共有リンク。時刻とカメラを ?t=310.5&cam=x,y,z,yaw,pitch のように URL に入れる。座標はゲームの中と同じ
export type Mode = "fp" | "tp" | "front";
export type Look =
  /** カット割り (自動カメラか、動画のカメラ)。時刻が同じなら同じところが映るので、URL には何も入れない */
  | { kind: "auto" }
  /** 人の視点。turn は、まわりを回したときの向きと距離 [yaw, pitch, distance] */
  | { kind: "player"; name: string; mode: Mode; turn?: ReadonlyArray<number> }
  | { kind: "chase" }
  /** 自由カメラ [x, y, z, yaw, pitch] */
  | { kind: "free"; at: ReadonlyArray<number> }
  /** 全体。見ている先と、向きと距離 [x, y, z, yaw, pitch, distance] */
  | { kind: "all"; at: ReadonlyArray<number> };
export interface Link {
  /** 録画の始まりからの秒数。無ければ、いつもの始まりから */
  seconds?: number;
  look: Look;
  /** 発光表示。はじめはオンなので、オフのときだけ URL に glow=0 を入れる */
  glow: boolean;
}

const MODES: ReadonlyArray<Mode> = ["fp", "tp", "front"];
const round = (v: number) => Math.round(v * 100) / 100;
const list = (values: ReadonlyArray<number>) => values.map(round).join(",");

export const readLink = (url: URL): Link => {
  const q = url.searchParams;
  const numbers = (name: string, length: number): ReadonlyArray<number> | undefined => {
    const text = q.get(name);
    const values = text?.split(",").map((v) => (v.trim() === "" ? Number.NaN : Number(v)));
    return values?.length === length && values.every((v) => Number.isFinite(v) && Math.abs(v) < 1e7) ? values : undefined;
  };
  // 前からある #t=310 の形も読めるようにしておく
  const seconds = numbers("t", 1)?.[0] ?? (/^#t=\d+$/.test(url.hash) ? Number(url.hash.slice(3)) : undefined);
  const [cam, all, name, mode] = [numbers("cam", 5), numbers("all", 6), q.get("player"), q.get("mode")];
  const look: Look = cam
    ? { kind: "free", at: cam }
    : all
      ? { kind: "all", at: all }
      : name
        ? { kind: "player", name, mode: MODES.find((e) => e === mode) ?? "tp", turn: numbers("turn", 3) }
        : { kind: q.has("chase") ? "chase" : "auto" };
  return { seconds, look, glow: q.get("glow") !== "0" };
};

export const makeLink = (page: string, { seconds, look, glow }: Link): string => {
  // カンマや小数点はそのまま使えるので、読みやすいように URLSearchParams は使わない
  const parts = [`t=${round(seconds ?? 0)}`];
  if (look.kind === "free") parts.push(`cam=${list(look.at)}`);
  else if (look.kind === "all") parts.push(`all=${list(look.at)}`);
  else if (look.kind === "chase") parts.push("chase=1");
  else if (look.kind === "player") {
    parts.push(`player=${encodeURIComponent(look.name)}`);
    if (look.mode !== "tp") parts.push(`mode=${look.mode}`);
    if (look.turn) parts.push(`turn=${list(look.turn)}`);
  }
  if (!glow) parts.push("glow=0");
  return `${page}?${parts.join("&")}`;
};
