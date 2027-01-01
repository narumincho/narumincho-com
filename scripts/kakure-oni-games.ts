// 隠れ鬼の 3D リプレイのデータ (public/replay/) から、いつ誰が鬼で、誰が誰を捕まえたかを取り出し、
// src/data/kakure-oni-games.json に書き出す。サイトのランキング (src/lib/oni-ranking.ts) の元になる
// 使い方: npm run kakure-oni-games (新しい回のリプレイを足したときや、参加者を直したとき)
import fs from "node:fs";
import { handovers } from "../src/replay/changes.ts";
import { loadReplay, type ReplayData, type Track } from "../src/replay/data.ts";
import { accountOf } from "./replay/names.ts";

const TICKS = 20;
/** ランキングに使わない回と、その理由 */
const SKIPPED: Record<number, string> = {
  4: "増やし鬼",
  5: "ゲーム中の録画が残っていない",
  6: "増やし鬼",
  7: "会場が広く、録画に映っていない人が多い",
  38: "闘技場での試合",
};
/** 1 回の録画のうち、使うゲーム (書いていない回はすべて) */
const USED_GAMES: Record<number, ReadonlyArray<number>> = { 27: [0] };

/** 始まってからこの時間までに鬼になっていて、渡した人がいなければ、最初の鬼とみなす */
const FIRST_ONI = 10 * TICKS;
/** 印を外してから次の人が付けるまでの、いちばん長い時間 */
const MAX_HANDOVER = 60 * TICKS;
/** 自分で印を付け直したとみなす、切れ目の長さ */
const MAX_REWEAR = 30 * TICKS;
/** 始まりと終わりから、この時間だけ映っていなくても、いたとみなす */
const EDGE = 60 * TICKS;
/** 映っていた時間がこれより短い人は、参加していないとみなす */
const MIN_PRESENT = 120 * TICKS;

// リプレイの読み込みはブラウザ用なので、ファイルを返す fetch を渡す
globalThis.fetch = async (name) => new Response(fs.readFileSync(String(name)));
const seconds = (tick: number) => Math.round(tick / TICKS);

type Span = [from: number, to: number];

/** 鬼だった時間。who は players の番号 */
interface Turn {
  who: number;
  from: number;
  to: number;
  /** 鬼を渡した人の、鬼だった時間 */
  by?: Turn | undefined;
  /** 最初の鬼か */
  first?: boolean;
  /** 次の時間とつなげたので、使わない */
  merged?: boolean;
}

/** src/data/kakure-oni-games.json の 1 ゲーム。時間はどれも、始まってからの秒数 */
interface Game {
  no: number;
  label?: string;
  length: number;
  players: ReadonlyArray<{ uuid?: string; name: string; from: number; to: number; exits?: ReadonlyArray<Span> }>;
  /** [players の番号, 鬼になった時刻, 鬼をやめた時刻] */
  oni: ReadonlyArray<[who: number, from: number, to: number]>;
  /** [時刻, 捕まえた人, 捕まった人] */
  catches: ReadonlyArray<[at: number, by: number, who: number]>;
}

/** 重なったり続いたりしている時間をまとめる */
const union = (spans: ReadonlyArray<Span>): ReadonlyArray<Span> => {
  const out: Span[] = [];
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (out.length && a <= out.at(-1)![1]) out.at(-1)![1] = Math.max(out.at(-1)![1], b);
    else out.push([a, b]);
  }
  return out;
};

/** 鬼だった時間の一覧から、渡した人と渡された人の組を作る。body は、参加者の番号から、その人の動きを引く */
const pair = (spans: ReadonlyArray<Turn>, start: number, end: number, body: ReadonlyArray<Track>, exact: boolean) => {
  const taken = spans.filter((s) => s.from > start);
  const given = spans.filter((s) => s.to < end);
  const ids = handovers(taken.map((s) => ({ who: s.who, at: s.from })), given.map((s) => ({ who: s.who, at: s.to })), body, exact);
  taken.forEach((s, i) => {
    s.by = given[ids[i]!];
  });
  for (const s of spans) s.first = !s.by && s.from <= start + FIRST_ONI;
};

const games: Game[] = [];
const warnings: string[] = [];
for (const no of fs.readdirSync("public/replay").map(Number).filter(Boolean).sort((a, b) => a - b)) {
  if (no in SKIPPED) continue;
  const { data, tracks } = await loadReplay(`public/replay/${no}/`, () => {});
  /** 名前 → 動き */
  const bodies: ReadonlyMap<string, Track> = new Map(data.players.map((p, i) => [p.name, tracks[i]!]));
  // 記事の記録画像がある回は、タッチされた時刻が分かる。ない回は、頭に鬼の印を付けていた時間を使う
  const touched = data.rows.some((r) => r.spans.some(([, , kind]) => kind === "touch"));

  data.games.forEach((game, index) => {
    if (USED_GAMES[no] && !USED_GAMES[no].includes(index)) return;
    const start = Math.max(0, game.start);
    const end = Math.min(game.end, data.ticks);

    const players: { name: string; uuid: string | undefined; from: number; to: number; exits: ReplayData["rows"][number]["spans"] }[] = [];
    for (const row of data.rows) {
      const flags = bodies.get(row.name)?.flags;
      if (!flags) continue;
      let from = -1;
      let to = -1;
      for (let t = start; t <= end; t++) {
        if (!(flags[t]! & 1)) continue;
        if (from < 0) from = t;
        to = t;
      }
      if (from < 0 || to - from < MIN_PRESENT) continue;
      if (from - start < EDGE) from = start;
      if (end - to < EDGE) to = end;
      players.push({ name: row.name, uuid: accountOf.get(data.players.find((p) => p.name === row.name)!.uuid), from, to, exits: row.spans.filter(([, , kind]) => kind === "exit") });
    }

    let spans = players.flatMap((p, who): ReadonlyArray<Turn> => {
      const list = touched
        ? data.rows.find((r) => r.name === p.name)!.spans.filter(([, , kind]) => kind === "touch")
        : data.players.find((e) => e.name === p.name)!.oni;
      return union(list.map(([a, b]): Span => [a, b])).map(([from, to]) => ({ who, from, to }));
    });
    // ほかの誰にも渡らずに同じ人が付け直したら、続けて鬼だったことにする
    for (const span of spans) {
      const next = spans.find((s) => s.who === span.who && s.from > span.to && s.from - span.to <= MAX_REWEAR);
      if (!next || spans.some((s) => s.who !== span.who && s.from >= span.to - TICKS && s.from <= next.from)) continue;
      next.from = span.from;
      span.merged = true;
    }
    spans = spans.filter((s) => !s.merged && s.to > start && s.from < end + MAX_HANDOVER);
    pair(spans, start, end, players.map((p) => bodies.get(p.name)!), touched);

    // 捕まった時刻は、捕まえた人が印を外した時刻
    const caughtAt = (s: Turn) => Math.max(start, s.by ? Math.min(s.by.to, s.from) : s.from);
    for (const s of spans) if (!s.by && !s.first && s.from < end) warnings.push(`第${no}回 ${seconds(s.from)}秒 ${players[s.who]!.name}: 誰に捕まったか分からない`);
    const oni = spans.filter((s) => caughtAt(s) < end).sort((a, b) => caughtAt(a) - caughtAt(b));
    const t = (tick: number) => seconds(Math.min(tick, end) - start);
    games.push({
      no,
      ...(game.label ? { label: game.label } : {}),
      length: seconds(end - start),
      players: players.map((p) => ({
        ...(p.uuid ? { uuid: p.uuid } : {}),
        name: p.name,
        from: t(p.from),
        to: t(p.to),
        ...(p.exits.length ? { exits: p.exits.map(([a, b]): Span => [t(Math.max(a, start)), t(b)]).filter(([a, b]) => b > a) } : {}),
      })),
      oni: oni.map((s) => [s.who, t(caughtAt(s)), t(s.to)]),
      catches: oni.filter((s) => s.by).map((s) => [t(caughtAt(s)), s.by!.who, s.who]),
    });
  });
}

/** 1 行に収まるものは 1 行で書く */
const line = (v: unknown) => JSON.stringify(v);
const json = games
  .map((g) => `  {\n    "no": ${g.no},${g.label ? ` "label": ${line(g.label)},` : ""} "length": ${g.length},\n    "players": [\n${g.players.map((p) => `      ${line(p)}`).join(",\n")}\n    ],\n    "oni": ${line(g.oni)},\n    "catches": ${line(g.catches)}\n  }`)
  .join(",\n");
const skipped = Object.entries(SKIPPED).map(([no, reason]) => `    ${line({ no: Number(no), reason })}`).join(",\n");
fs.writeFileSync("src/data/kakure-oni-games.json", `{\n  "skipped": [\n${skipped}\n  ],\n  "games": [\n${json}\n]\n}\n`);
console.log(`kakure-oni-games: ${games.length} ゲーム, ${games.reduce((n, g) => n + g.catches.length, 0)} 回の交代`);
if (warnings.length) console.log(warnings.map((w) => `  ${w}`).join("\n"));
