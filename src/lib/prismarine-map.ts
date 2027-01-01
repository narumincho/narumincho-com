// 巨大迷宮 floor 6「プリズマリンの迷宮」の地図を、HTML の中の SVG で描く。astro.config.ts が、記事の <div data-prismarine-map="<言語>"></div> をこれに置き換える。
// 壁の元は Google スプレッドシート「迷宮最後の迷路」。階段・らせん階段・エメラルド・滝・ランプなどの位置と、壁の細かい違いは、
// 隠れ鬼 #12 の 3D リプレイ (public/replay/12/) のブロックに合わせてある。
//
// src/data/prismarine-labyrinth.json
// - floors: 1 行が地図の 1 行。cells がマス (. 床, e エメラルド, s 看板, l レッドストーンランプ, w 中央の吹き抜け, o 階段などの穴, 空白 建物の外)、
//   right と bottom がマスの右と下の壁 (# 壁, D 鉄のドア, w 滝のある壁, : 滝の裏の通り道, . 何も無し)。top は一番上の壁で、左端はどの行も壁
// - stairs: 階段。from の階の (x, y) のマスにあり、up の向きに上る
// - spiral: 中央のらせん階段。up の無いものは踊り場
// - arrows: 0F の天井の矢印のとおりに進む道 (マス)。pumpkins: 0F のジャック・オー・ランタン (ブロック)
import fs from "node:fs";
import { type Lang, LANGS } from "../i18n/lang.ts";

type Direction = "up" | "down" | "left" | "right";
interface Row {
  cells: string;
  right: string;
  bottom: string;
}
interface Floor {
  name: string;
  top: string;
  rows: ReadonlyArray<Row>;
}

const MAP: {
  floors: ReadonlyArray<Floor>;
  stairs: ReadonlyArray<{ name: string; from: number; x: number; y: number; up: Direction }>;
  spiral: ReadonlyArray<{ floor: number; x: number; y: number; up?: Direction }>;
  arrows: ReadonlyArray<[x: number, y: number]>;
  pumpkins: ReadonlyArray<[x: number, y: number]>;
} = JSON.parse(fs.readFileSync(new URL("../data/prismarine-labyrinth.json", import.meta.url), "utf8"));

const WORDS = {
  title: { ja: "プリズマリンの迷宮の地図", en: "Map of the Prismarine Labyrinth", eo: "Mapo de la Prismarina Labirinto" },
  note: {
    ja: "同じアルファベットの階段で、上下の階がつながっています。中央のらせん階段には、0F の鉄のドアから入ります。",
    en: "Stairs with the same letter connect the floors above and below. The spiral staircase in the middle is entered through the iron door on 0F.",
    eo: "Ŝtuparoj kun la sama litero ligas la etaĝojn supre kaj malsupre. En la spiralan ŝtuparon en la mezo oni eniras tra la fera pordo en 0F.",
  },
  up: { ja: "上の階への階段", en: "stairs up", eo: "ŝtuparo supren" },
  down: { ja: "下の階への階段", en: "stairs down", eo: "ŝtuparo malsupren" },
  emerald: { ja: "エメラルド", en: "emerald", eo: "smeraldo" },
  waterfall: { ja: "滝", en: "waterfall", eo: "akvofalo" },
  behind: { ja: "滝の裏の通り道", en: "way behind the waterfall", eo: "vojo malantaŭ la akvofalo" },
  route: { ja: "天井の矢印の道", en: "route of the ceiling arrows", eo: "vojo laŭ la sagoj sur la plafono" },
  pumpkin: { ja: "ジャック・オー・ランタン", en: "jack-o'-lantern", eo: "lanterna kukurbo" },
  lamp: { ja: "レッドストーンランプ", en: "redstone lamp", eo: "ruĝona lampo" },
  sign: { ja: "看板", en: "sign", eo: "ŝildo" },
  door: { ja: "鉄のドア", en: "iron door", eo: "fera pordo" },
  entrance: { ja: "入口", en: "Entrance", eo: "Enirejo" },
  outside: { ja: "外から乗り移る", en: "Jump across from outside", eo: "Saltu de ekstere" },
  animals: { ja: "動物", en: "Animals", eo: "Bestoj" },
  parkour: { ja: "アスレチック", en: "Parkour", eo: "Parkuro" },
  emeralds: { ja: "エメラルドの\n数は?", en: "How many\nemeralds?", eo: "Kiom da\nsmeraldoj?" },
};

/** 1 マスはブロック 4 つ分 (通路が 3、壁が 1)。SVG の 1 が 1 ブロック */
const CELL = 4;
const COLUMNS = 9;
const ROWS = 16;
const WIDTH = COLUMNS * CELL + 1;
const HEIGHT = ROWS * CELL + 1;
/** 地図の上下の、文字を書くところ */
const MARGIN = 3;

const STEP: Record<Direction, [x: number, y: number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
/** 上から見て、上を向いた三角を何度回すか */
const TURN: Record<Direction, number> = { up: 0, right: 90, down: 180, left: 270 };
const OPPOSITE: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };

/** マスの真ん中 */
const middle = (n: number) => n * CELL + 2.5;
const rect = (name: string, x: number, y: number, width: number, height: number) => `<rect class="${name}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;
const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
/** 改行した文字は、(x, y) を真ん中にして縦に並べる */
const label = (text: string, x: number, y: number, anchor: "start" | "middle" | "end" = "middle") =>
  text
    .split("\n")
    .map((line, i, { length }) => `<text class="map-label" x="${x}" y="${y + (i - (length - 1) / 2) * 2.2}" text-anchor="${anchor}" dominant-baseline="central">${escape(line)}</text>`)
    .join("");

const emerald = (x: number, y: number) =>
  `<path class="map-emerald" d="M${x - 0.55} ${y - 1.05}h1.1l.65.65v.8l-.65.65h-1.1l-.65-.65v-.8z"/><path class="map-emerald-light" d="M${x - 0.35} ${y - 0.6}h.7v1.2h-.7z"/>`;
const lamp = (x: number, y: number) => `<rect class="map-lamp" x="${x - 0.8}" y="${y - 0.8}" width="1.6" height="1.6" rx=".3"/>`;
const sign = (x: number, y: number) => `<path class="map-sign" d="M${x - 1.1} ${y - 1}h2.2v1.3h-.9v.8h-.4v-.8h-.9z"/>`;
const pumpkin = (x: number, y: number) => `<rect class="map-pumpkin" x="${x - 0.5}" y="${y - 0.5}" width="1" height="1" rx=".2"/>`;
const waterfall = (x: number, y: number) => `<rect class="map-fall" x="${x - 0.5}" y="${y - 1.1}" width="1" height="2.2" rx=".3"/>`;

/** 階段の段。マスの両はしの壁の線まで使って 5 段ある */
const steps = (name: string, x: number, y: number, up: Direction) => {
  const [dx, dy] = STEP[up];
  return Array.from({ length: 5 }, (_, i) => {
    const at = dx + dy > 0 ? i : 4 - i;
    const shade = `${name} map-step-${i + 1}`;
    return dx ? rect(shade, x * CELL + at, y * CELL + 1, 1, 3) : rect(shade, x * CELL + 1, y * CELL + at, 3, 1);
  }).join("");
};
/** 進む向きの三角     @param back マスの真ん中から、どれだけ手前に先を置くか */
const arrow = (name: string, x: number, y: number, to: Direction, back: number = -0.5) => `<path class="${name}" transform="translate(${middle(x)} ${middle(y)}) rotate(${TURN[to]})" d="M0 ${back}l.85.95h-1.7z"/>`;
/** 階段の入り口に置く三角の、back の値 */
const ENTRY = 1.4;
const badge = (name: string, x: number, y: number) =>
  `<circle class="map-badge" cx="${middle(x)}" cy="${middle(y)}" r="1.3"/><text class="map-badge-name" x="${middle(x)}" y="${middle(y)}" text-anchor="middle" dominant-baseline="central">${name}</text>`;

/** 壁。両はしの柱まで含めて 1 マスに 5 ブロック */
const walls = ({ top, rows }: Floor) => {
  let solid = "";
  let others = "";
  const add = (x: number, y: number, width: number, height: number) => (solid += `M${x} ${y}h${width}v${height}h${-width}z`);
  [...top].forEach((mark, x) => mark === "#" && add(x * CELL, 0, CELL + 1, 1));
  rows.forEach(({ cells, right, bottom }, y) => {
    if (cells[0] !== " ") add(0, y * CELL, 1, CELL + 1);
    for (let x = 0; x < COLUMNS; x++) {
      const [left, up] = [x * CELL, y * CELL];
      if (right[x] === "#") add(left + CELL, up, 1, CELL + 1);
      if (right[x] === "w" || right[x] === ":") {
        // 滝は壁の線の上に落ちていて、壁はその裏にへこんでいる。滝の廊下は 1 列目 (0 から数えて) にある
        const back = x === 0 ? left + CELL - 1 : left + CELL + 1;
        add(left + CELL, up, 1, 1);
        add(left + CELL, up + CELL, 1, 1);
        add(back, up, 1, 1);
        add(back, up + CELL, 1, 1);
        if (right[x] === "w") add(back, up, 1, CELL + 1);
        else others += `<path class="map-behind" d="M${left + CELL - 1.6} ${up + 2.5}h4.2"/>`;
        others += waterfall(left + CELL + 0.5, up + 2.5);
      }
      if (bottom[x] === "#") add(left, up + CELL, CELL + 1, 1);
      if (bottom[x] === "D") {
        add(left, up + CELL, 2, 1);
        add(left + 3, up + CELL, 2, 1);
        others += rect("map-door", left + 2, up + CELL, 1, 1);
      }
    }
  });
  return `<path class="map-wall" d="${solid}"/>${others}`;
};

/** 床。となりのマスとの間も塗る */
const ground = ({ name, rows }: Floor) =>
  rows
    .flatMap(({ cells }, y) =>
      [...cells].map((cell, x) => (cell === " " ? "" : rect(cell === "o" || (cell === "w" && name !== "0F") ? "map-hole" : "map-floor", x * CELL, y * CELL, CELL + 1, CELL + 1))),
    )
    // 穴が床に隠れないように、床を先に描く
    .sort((a, b) => Number(a.includes("map-hole")) - Number(b.includes("map-hole")))
    .join("");

const drawFloor = (index: number, lang: Lang) => {
  const floor = MAP.floors[index]!;
  const word = (key: keyof typeof WORDS) => WORDS[key][lang];
  const parts = [ground(floor)];

  // 中央の吹き抜けの水
  parts.push(index === 0 ? rect("map-water", 17, 37, 3, 3) : rect("map-water", 18, 38, 1, 1));
  for (const { x, y, up } of MAP.spiral.filter((part) => part.floor === index)) {
    parts.push(up ? steps("map-up", x, y, up) + arrow("map-arrow", x, y, up) : rect("map-landing", x * CELL + 1, y * CELL + 1, 3, 3));
  }
  for (const { x, y, up } of MAP.stairs.filter((stairs) => stairs.from === index)) {
    parts.push(steps("map-up", x, y, up), arrow("map-arrow", x, y, up, ENTRY));
  }
  for (const { x, y, up } of MAP.stairs.filter((stairs) => stairs.from === index - 1)) {
    parts.push(steps("map-down", x, y, up), arrow("map-arrow", x, y, OPPOSITE[up], ENTRY));
  }
  parts.push(walls(floor));

  if (index === 0) {
    const start = `${middle(4)} ${HEIGHT + 0.4}`;
    parts.push(`<path class="map-route" d="M${start}L${MAP.arrows.map(([x, y]) => `${middle(x)} ${middle(y)}`).join("L")}"/>`);
    // 曲がり角ごとに、次に進む向きを付ける
    MAP.arrows.slice(0, -1).forEach(([x, y], i) => {
      const [nextX, nextY] = MAP.arrows[i + 1]!;
      const to = nextX > x ? "right" : nextX < x ? "left" : nextY > y ? "down" : "up";
      parts.push(arrow("map-route-arrow", (x + nextX) / 2, (y + nextY) / 2, to));
    });
    parts.push(MAP.pumpkins.map(([x, y]) => pumpkin(x + 0.5, y + 0.5)).join(""));
    parts.push(label(`↑ ${word("entrance")}`, middle(4), HEIGHT + MARGIN / 2 + 0.2));
  }
  floor.rows.forEach(({ cells }, y) => {
    [...cells].forEach((cell, x) => {
      if (cell === "e") parts.push(emerald(middle(x), middle(y)));
      if (cell === "l") parts.push(lamp(middle(x), middle(y)));
      if (cell === "s") parts.push(sign(middle(x), middle(y)));
    });
  });
  for (const { name, x, y } of MAP.stairs.filter((stairs) => stairs.from === index || stairs.from === index - 1)) parts.push(badge(name, x, y));

  if (index === 1) {
    parts.push(label(`${word("outside")} ↓`, WIDTH - 1, -MARGIN / 2, "end"));
    for (const x of [0, 2, 4]) parts.push(label(word("animals"), (x + 1) * CELL + 0.5, CELL + 0.5));
  }
  if (index === 1 || index === 2) parts.push(label(word("parkour"), 6.5, 44.5));
  if (index === 3) parts.push(label(word("emeralds"), 21.6, middle(6), "start"));

  // 建物の無い行は切り取る。文字は、入口と外からの入り方がある階だけ、外側に書く
  const used = floor.rows.flatMap(({ cells }, y) => (cells.trim() ? [y] : []));
  const start = Math.min(...used) * CELL - (index === 1 ? MARGIN : 0);
  const end = (Math.max(...used) + 1) * CELL + 1 + (index === 0 ? MARGIN : 0);
  return `<div class="prismarine-floor"><h4>${floor.name}</h4><svg viewBox="0 ${start} ${WIDTH} ${end - start}" role="img" aria-label="${escape(`${word("title")} ${floor.name}`)}">${parts.join("")}</svg></div>`;
};

/** 地図の印の説明 */
const legend = (lang: Lang) => {
  /** マス 1 つ分 (0〜5) の絵 */
  const marks: ReadonlyArray<[keyof typeof WORDS, string]> = [
    ["up", steps("map-up", 0, 0, "up") + arrow("map-arrow", 0, 0, "up", ENTRY) + badge("A", 0, 0)],
    ["down", steps("map-down", 0, 0, "up") + arrow("map-arrow", 0, 0, "down", ENTRY) + badge("A", 0, 0)],
    ["emerald", emerald(2.5, 2.5)],
    ["route", `<path class="map-route" d="M0 2.5h5"/>${arrow("map-route-arrow", 0, 0, "right")}`],
    ["sign", sign(2.5, 2.5)],
    ["pumpkin", pumpkin(2.5, 2.5)],
    ["door", rect("map-wall", 0, 2, 5, 1) + rect("map-door", 2, 2, 1, 1)],
    ["waterfall", rect("map-wall", 1, 0, 1, 5) + waterfall(2.5, 2.5)],
    ["behind", `<path class="map-behind" d="M.4 2.5h4.2"/>${waterfall(2.5, 2.5)}`],
    ["lamp", lamp(2.5, 2.5)],
  ];
  return `<ul class="prismarine-legend">${marks.map(([key, mark]) => `<li><svg viewBox="0 0 5 5" aria-hidden="true">${rect("map-floor", 0, 0, 5, 5)}${mark}</svg>${escape(WORDS[key][lang])}</li>`).join("")}</ul>`;
};

export const prismarineMap = (lang: string) => {
  const to = LANGS.find((e) => e === lang);
  if (!to) throw new Error(`プリズマリンの迷宮の地図に ${lang} はありません`);
  return `<figure class="prismarine-map"><figcaption><b>${WORDS.title[to]}</b> ${WORDS.note[to]}</figcaption>${legend(to)}<div class="prismarine-floors">${MAP.floors.map((_, index) => drawFloor(index, to)).join("")}</div></figure>`;
};
