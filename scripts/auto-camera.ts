// 隠れ鬼の 3D リプレイのデータ (public/replay/<回>/) から、自動カメラのカット割りと、場面ごとの曲や効果音の割り振りを作り、camera.bin に書き出す
// 使い方: npm run auto-camera -- 48 (回を省くと全部。新しい回のリプレイを作ったあとに実行)
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import zlib from "node:zlib";
import { changesOf } from "../src/replay/changes.ts";
import { loadReplay } from "../src/replay/data.ts";
import { World } from "../src/replay/world.ts";
import { direct } from "./replay/director.ts";
import { huntsOf, scoreOf } from "./replay/score.ts";
import { Sight } from "./replay/sight.ts";

/** 自動カメラを作らない回と、その理由 */
const SKIPPED: Record<number, string> = { 1: "当日の動画のカメラを使う" };

const round = (v: number, n: number) => Math.round(v * n) / n;

/** 省いてもよいずれ [ブロック] と [度] */
const LOOSE: ReadonlyArray<number> = [0.02, 0.02, 0.02, 0.15, 0.15];
/** まっすぐ動いているあいだの点を省く (Ramer-Douglas-Peucker) */
const thin = (keys: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<ReadonlyArray<number>> => {
  if (keys.length < 3) return keys;
  const [first, last] = [keys[0]!, keys.at(-1)!];
  let [worst, at] = [1, 0];
  for (let i = 1; i < keys.length - 1; i++) {
    const f = (keys[i]![0]! - first[0]!) / (last[0]! - first[0]!);
    const error = Math.max(...LOOSE.map((l, k) => Math.abs(first[k + 1]! + (last[k + 1]! - first[k + 1]!) * f - keys[i]![k + 1]!) / l));
    if (error > worst) [worst, at] = [error, i];
  }
  return at === 0 ? [first, last] : [...thin(keys.slice(0, at + 1)).slice(0, -1), ...thin(keys.slice(at))];
};

async function make(no: number) {
  // リプレイの読み込みはブラウザ用なので、ファイルを返す fetch を渡す
  globalThis.fetch = async (name) => new Response(fs.readFileSync(String(name)));
  const dir = `public/replay/${no}/`;
  const replay = await loadReplay(dir, () => {});
  const changes = changesOf(replay.data, replay.tracks);
  const world = new World(replay);
  const sight = new Sight(world, replay.data);
  const hunts = huntsOf(replay, sight, changes);
  const shots = direct(replay, world, sight, changes, hunts);
  const score = scoreOf(replay, hunts, shots);
  const cuts = shots.map(({ a, b, panes, who, cast, eye, glow, clip }) => ({
    a,
    b,
    who,
    cast,
    eye,
    glow,
    clip,
    panes: panes.map((p) => ({ ...p, keys: thin(p.keys).map(([t, x, y, z, yaw, pitch]) => [t, round(x!, 100), round(y!, 100), round(z!, 100), round(yaw!, 10), round(pitch!, 10)]) })),
  }));
  const bytes = zlib.gzipSync(JSON.stringify({ shots: cuts, score }), { level: 9 });
  fs.writeFileSync(`${dir}camera.bin`, bytes);
  const touches = shots.filter((s) => s.touch);
  const seen = (list: typeof shots) => `${Math.round((list.reduce((sum, s) => sum + s.seen * (s.b - s.a), 0) / Math.max(1, list.reduce((sum, s) => sum + s.b - s.a, 0))) * 100)}%`;
  const shown = score.finds.filter(([t, o, p]) => shots.some((s) => t >= s.a && t < s.b && (s.cast.includes(o) || s.cast.includes(p)))).length;
  const action = score.action.reduce((sum, [a, b]) => sum + b - a, 0) / replay.data.ticks;
  console.log(`第${no}回 発見 ${shown}/${score.finds.length}、追いかけの曲 ${score.action.length} 回 ${Math.round(action * 100)}%、角笛 ${score.horns.length}、${shots.length} カット、見えている割合 ${seen(shots)}、タッチ ${touches.length}/${changes.length} (${seen(touches)}) ${(bytes.length / 1024).toFixed(0)} KB`);
}

const numbers = process.argv.slice(2).map(Number);
if (numbers.length === 1) await make(numbers[0]!);
else {
  // 1 回ずつ別のプロセスで、同時に進める
  const queue = numbers.length ? numbers : fs.readdirSync("public/replay").map(Number).filter((no) => no && !(no in SKIPPED)).sort((a, b) => a - b);
  const work = async () => {
    for (let no = queue.shift(); no !== undefined; no = queue.shift()) {
      await new Promise<void>((done) =>
        execFile(process.execPath, [import.meta.filename, String(no)], (error, stdout, stderr) => {
          process.stdout.write(stdout);
          if (error) {
            process.exitCode = 1;
            console.error(`第${no}回 失敗: ${stderr.split("\n").slice(0, 8).join("\n")}`);
          }
          done();
        }),
      );
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, os.availableParallelism() - 2) }, work));
}
