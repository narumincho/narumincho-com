// メガミンクスのアプリ (public/apps/megaminx/index.html) の、色を入力したときに、ほかの未確定の色を合わせ直す計算のテスト
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

interface Piece {
  /** その場所のステッカーの番号 */
  st: ReadonlyArray<number>;
  /** そろったときの色 */
  faces: ReadonlyArray<string>;
}

interface Model {
  MM: {
    names: ReadonlyArray<string>;
    stickers: ReadonlyArray<{ kind: "c" | "e" | "k" }>;
    solved: () => string[];
    apply: (state: ReadonlyArray<string>, move: { pre: string; f: string; amt: number }) => string[];
  };
  PM: {
    edges: ReadonlyArray<Piece>;
    corners: ReadonlyArray<Piece>;
    fromStickers: (colors: ReadonlyArray<string>) => { s: unknown; errs: ReadonlyArray<unknown> };
    check: (state: unknown) => ReadonlyArray<string>;
  };
  CN: {
    complete: (colors: ReadonlyArray<string>, fixed: ReadonlyArray<boolean>) => ReadonlyArray<string> | null;
    options: (colors: ReadonlyArray<string>, fixed: ReadonlyArray<boolean>, sticker: number) => ReadonlyArray<string>;
  };
}

/** アプリの HTML から、画面を使わない計算の部分だけを取り出す */
const loadModel = (): Model => {
  const html = fs.readFileSync("public/apps/megaminx/index.html", "utf8");
  const start = html.lastIndexOf("<script>") + "<script>".length;
  const end = html.indexOf("// Reading sticker colours from photos", start);
  assert.ok(end > start, "計算の部分が見つかりません");
  return new Function(`${html.slice(start, end)}; const pm = PM(MM); return { MM, PM: pm, CN: CONS(MM, pm) };`)();
};

const { MM, PM, CN } = loadModel();

/** 毎回同じ順に出る乱数 */
const createRandom = (seed: number) => (max: number): number => {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  return Math.floor((seed / 2 ** 32) * max);
};

const isLegal = (colors: ReadonlyArray<string>): boolean => {
  const { s, errs } = PM.fromStickers(colors);
  return errs.length === 0 && PM.check(s).length === 0;
};

const countChanges = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): number => a.filter((color, i) => color !== b[i]).length;

/** 変わる枚数が limit 以下の、実物でありえる配置があるか。総当たりで調べる */
const existsWithin = (pieces: ReadonlyArray<Piece>, colors: ReadonlyArray<string>, fixed: ReadonlyArray<boolean>, limit: number): boolean => {
  const twists = pieces[0]!.st.length;
  // その場所に、そのパーツをその向きで置いたときに変わる枚数
  const costs = pieces.map(({ st }) =>
    pieces.map(({ faces }) =>
      Array.from({ length: twists }, (_, twist) => {
        const changed = st.filter((sticker, i) => faces[(i - twist + twists) % twists] !== colors[sticker]);
        return changed.some((sticker) => fixed[sticker]) ? Infinity : changed.length;
      })
    )
  );
  const lowest = costs.map((row) => row.map((byTwist) => Math.min(...byTwist)));
  const used = new Set<number>();
  const search = (slot: number, cost: number, oddSwaps: boolean, twist: number): boolean => {
    if (slot === pieces.length) return !oddSwaps && twist % twists === 0;
    let rest = 0;
    for (let s = slot; s < pieces.length; s++) {
      let min = Infinity;
      for (let p = 0; p < pieces.length; p++) if (!used.has(p) && lowest[s]![p]! < min) min = lowest[s]![p]!;
      rest += min;
    }
    if (cost + rest > limit) return false;
    for (let p = 0; p < pieces.length; p++) {
      if (used.has(p)) continue;
      const larger = [...used].filter((other) => other > p).length;
      used.add(p);
      for (let t = 0; t < twists; t++) {
        if (cost + costs[slot]![p]![t]! <= limit && search(slot + 1, cost + costs[slot]![p]![t]!, oddSwaps !== (larger % 2 === 1), twist + t)) return true;
      }
      used.delete(p);
    }
    return false;
  };
  return search(0, 0, false, 0);
};

/** 確定した所の色はそのままで、実物でありえて、それより少ない枚数では済まないこと */
const assertNearest = (colors: ReadonlyArray<string>, fixed: ReadonlyArray<boolean>): void => {
  const result = CN.complete(colors, fixed);
  assert.ok(result);
  assert.ok(isLegal(result), "実物ではありえない配置です");
  assert.ok(colors.every((color, i) => !fixed[i] || result[i] === color), "確定した色が変わりました");
  for (const pieces of [PM.edges, PM.corners]) {
    const stickers = pieces.flatMap(({ st }) => st);
    const changes = countChanges(stickers.map((i) => colors[i]!), stickers.map((i) => result[i]!));
    if (changes > 0) assert.ok(!existsWithin(pieces, colors, fixed, changes - 1), `${changes} 枚より少ない変更で済みます`);
  }
};

const scramble = (random: (max: number) => number): string[] => {
  let colors = MM.solved();
  for (let i = 0; i < 40; i++) colors = MM.apply(colors, { pre: "", f: MM.names[random(12)]!, amt: 1 + random(4) });
  return colors;
};

for (const [percent, cases] of [[0, 6], [30, 10], [60, 20], [80, 30]] as const) {
  test(`${percent}% が確定しているときに 1 枚の色を選ぶと、ほかの変更が最少になる`, () => {
    const random = createRandom(percent + 1);
    let checked = 0;
    while (checked < cases) {
      const colors = scramble(random);
      const fixed = MM.stickers.map(({ kind }) => kind === "c" || random(100) < percent);
      const sticker = random(MM.stickers.length);
      if (MM.stickers[sticker]!.kind === "c") continue;
      const options = CN.options(colors, fixed, sticker).filter((color) => color !== colors[sticker]);
      if (options.length === 0) continue;
      colors[sticker] = options[random(options.length)]!;
      fixed[sticker] = true;
      assertNearest(colors, fixed);
      checked++;
    }
  });
}

test("未確定の色が実物ではありえないときも、変更が最少になる", () => {
  const random = createRandom(7);
  for (let i = 0; i < 10; i++) {
    const colors = scramble(random);
    const fixed = MM.stickers.map(({ kind }) => kind === "c" || random(100) < 50);
    for (let j = 0; j < 4; j++) {
      const sticker = random(MM.stickers.length);
      if (!fixed[sticker]) colors[sticker] = MM.names[random(12)]!;
    }
    assertNearest(colors, fixed);
  }
});

test("すでにありえる配置なら、何も変えない", () => {
  const colors = scramble(createRandom(3));
  assert.deepEqual(CN.complete(colors, MM.stickers.map(({ kind }) => kind === "c")), colors);
});
