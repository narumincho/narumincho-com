// 空の色と花火のもと (data.bin の sky と fireworks) を、録画から取り出す。convert.ts が使う。
// 直接動かすと、もうある data.bin に、この 2 つだけを足す (ほかの変換はやり直さない)
//   node scripts/replay/sky.ts 1 2 3            (回を省くとすべて)
//   node scripts/replay/sky.ts --dir <フォルダー>   録画を <フォルダー>/<回>.zip から読む
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { keyOf, LOCAL_DIR } from "../../src/lib/recordings.ts";
import type { ReplayData, SkyData } from "../../src/replay/data.ts";
import { type Log, readFlashback, type Recording } from "./flashback.ts";
import type { Explosion } from "./item.ts";
import { loadIds } from "./minecraft.ts";

const ROOT = path.join(import.meta.dirname, "../..");
const CACHE = path.join(ROOT, "node_modules/.cache/replay");
const OUT = path.join(ROOT, "public/replay");
/** 時刻が、進み方からの予想とこれだけ違ったら書く [tick] */
const DRIFT = 20;
/** 会場からこれより離れた花火は、見えないので入れない */
const FAR = 200;

const round = (v: number) => Math.round(v * 10) / 10;
/** 色は数のことも "#78a7ff" のこともある */
const color = (v: unknown, other: number): number => (typeof v === "string" ? Number.parseInt(v.slice(-6), 16) : typeof v === "number" ? v & 0xffffff : other);

/** 空の色のもと。時刻の知らせがなければ undefined */
export const skyOf = (rec: Pick<Recording, "biomes" | "time" | "rain" | "thunder">, ticks: number, dimension: string, biomeName: string | undefined): SkyData | undefined => {
  const data = rec.biomes.find((b) => b.name === biomeName)?.data;
  // 1.21.11 から、色の置き場所が変わった
  const own = data?.attributes ?? {};
  const of = (name: string) => own[`minecraft:visual/${name}`]?.argument ?? own[`minecraft:visual/${name}`] ?? own[`visual/${name}`] ?? data?.effects?.[name];
  const colors = { sky: color(of("sky_color"), 0x78a7ff), fog: color(of("fog_color"), 0xc0d8ff) };
  // 空のない次元は、どこを見ても霧の色
  if (!/overworld|^minecraft:world/.test(dimension) && /nether|end/.test(dimension)) return { ...colors, still: true, time: [], rain: [], thunder: [] };
  const time: SkyData["time"] = [];
  for (const [t, at, runs] of rec.time) {
    if (t > ticks) break;
    const last = time.at(-1);
    const guess = last && last[1] + (last[2] ? t - last[0] : 0);
    if (!last || last[2] !== Number(runs) || Math.abs(guess! - at) > DRIFT) time.push([t, at, Number(runs)]);
  }
  if (!time.length) return undefined;
  // 1 tick ごとに少しずつ変わるので、間引いて書く (描くときに間をつなぐ)
  const thin = (log: Log<number>): Log<number> => {
    const out: Log<number> = [];
    log.filter(([t]) => t <= ticks).forEach(([t, v], i, all) => {
      const turn = i === 0 || i === all.length - 1 || t - all[i - 1]![0] > 5 || all[i + 1]![0] - t > 5;
      if (turn || Math.abs(v - out.at(-1)![1]) >= 0.2) out.push([t, Math.round(v * 100) / 100]);
    });
    return out.length === 1 && out[0]![1] === 0 ? [] : out;
  };
  return { ...colors, time, rain: thin(rec.rain), thunder: thin(rec.thunder) };
};

type Place = [x: number, y: number, z: number];
type Fireworks = NonNullable<ReplayData["fireworks"]>;

/** 花火の並び。無ければ undefined */
export const fireworksOf = (rec: Pick<Recording, "rockets">, ticks: number, dimension: string, [x0, y0, z0]: Place, [nx, , nz]: Place): Fireworks | undefined => {
  /** 同じ花火をまとめる。[形, 色, 変わったあとの色, 尾を引くか, 点滅するか] の並び */
  const kinds: Fireworks["kinds"] = [];
  const index = new Map<string, number>();
  const list: Fireworks["list"] = [];
  for (const { t0, burst, from, to, item, dimension: d } of rec.rockets) {
    const stars: ReadonlyArray<Explosion> | undefined = item?.components.fireworks;
    if (burst === undefined || burst > ticks || d !== dimension || !stars?.length) continue;
    const [x, , z] = [to[0] - x0, 0, to[2] - z0];
    if (x < -FAR || z < -FAR || x > nx + FAR || z > nz + FAR) continue;
    const kind = stars.map((s): Fireworks["kinds"][number][number] => [s.shape, s.colors, s.fade, Number(s.trail), Number(s.twinkle)]);
    const key = JSON.stringify(kind);
    if (!index.has(key)) index.set(key, kinds.push(kind) - 1);
    const at = ([a, b, c]: Place) => [round(a - x0), round(b - y0), round(c - z0)];
    list.push([t0, burst - t0, index.get(key)!, ...at(from), ...at(to)]);
  }
  return list.length ? { kinds, list } : undefined;
};

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  const args = process.argv.slice(2);
  const dir = args[0] === "--dir" ? args.splice(0, 2)[1] : undefined;
  const all = fs.readdirSync(OUT).filter((n) => fs.existsSync(path.join(OUT, n, "data.bin")));
  for (const no of args.length ? args : all.sort((a, b) => Number(a) - Number(b))) {
    const file = dir ? path.join(dir, `${no}.zip`) : path.join(LOCAL_DIR, Number(no) ? keyOf(Number(no)) : `flashback/${no}.zip`);
    if (!fs.existsSync(file)) {
      console.log(`${no} 録画がありません (${file})`);
      continue;
    }
    const bin = path.join(OUT, no, "data.bin");
    const { sky: _sky, fireworks: _fireworks, ...data }: ReplayData & { biome: { names: ReadonlyArray<string> } } = JSON.parse(zlib.gunzipSync(fs.readFileSync(bin)).toString("utf8"));
    const rec = readFlashback(file, (version) => loadIds(version, CACHE));
    /** 遊んでいた次元。長くいたところ */
    const spent = new Map<string, number>();
    rec.dimensions.forEach(([t, d], i) => spent.set(d, (spent.get(d) ?? 0) + (rec.dimensions[i + 1]?.[0] ?? rec.ticks) - t));
    const dimension = [...spent].sort((a, b) => b[1] - a[1])[0]![0];
    const sky = skyOf(rec, data.ticks, dimension, data.biome.names[0]);
    const fireworks = fireworksOf(rec, data.ticks, dimension, data.origin, data.size);
    fs.writeFileSync(bin, zlib.gzipSync(JSON.stringify({ ...data, ...(sky ? { sky } : {}), ...(fireworks ? { fireworks } : {}) }), { level: 9 }));
    const clock = (t: number) => { const at = ((t % 24000) + 30000) % 24000; return `${Math.floor(at / 1000)}:${String(Math.floor((at % 1000) * 0.06)).padStart(2, "0")}`; };
    console.log(`${no} ${rec.meta.version_string} ${dimension.replace("minecraft:", "")} ${data.biome.names[0]} #${sky?.sky.toString(16)}/#${sky?.fog.toString(16)} 時刻 ${sky?.time.map((e) => `${clock(e[1])}${e[2] ? "" : "(停止)"}`).slice(0, 4).join(",")} x${sky?.time.length} 雨 ${Math.max(0, ...(sky?.rain ?? []).map((e) => e[1]))} 花火 ${fireworks?.list.length ?? 0}${rec.warnings.size ? ` 注意 ${rec.warnings.size}` : ""}`);
  }
}
