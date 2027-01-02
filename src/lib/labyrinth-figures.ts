// 巨大迷宮のヒントの図を、HTML の中の SVG で描く。astro.config.ts が、記事の <div data-labyrinth-figure="<図の名前>" data-lang="<言語>"></div> をこれに置き換える。
// 壁・看板・ランプ・かぼちゃの位置は、3D のデータ (public/labyrinth/) のブロックから読む。道順だけは手で書いてあり、そのとおりに歩けることを labyrinth-figures.test.ts で確かめている。
// 地図は北が上で、SVG の座標はゲームの中の x と z のまま。見た目は src/styles/article.css の .map-* と .lab-*
import type { Lang } from "../i18n/lang.ts";
import { LANGS } from "../i18n/lang.ts";
import type { PaletteEntry } from "../replay/data.ts";
import { blockAt, signs } from "./labyrinth-blocks.ts";

/** 地図の上の点。ブロックの角が整数 */
export type Point = readonly [x: number, z: number];
/** [左, 上, 幅, 高さ] */
type Box = readonly [x: number, z: number, width: number, height: number];
type Translate = (ja: string, en: string, eo: string) => string;

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

/* ---------- ブロックを調べる ---------- */

/** 立方体ではないブロックのうち、体が通り抜けられるもの */
const PASSABLE = /door|sign|torch|carpet|ladder|vine|button|lever|pressure|grass$|fern|flower|dandelion|poppy|bush$|tulip|lichen|roots|sprouts|lantern$|chain|rail|head|skull|candle|water/;

const passable = (block: PaletteEntry | undefined) => !block || (block.k === "w" ? !block.e : block.k === "b" && PASSABLE.test(block.n));

/** そこに立てるか。足元に 1 段の段差があってもよい */
const walkable = (x: number, y: number, z: number): boolean => {
  const open = (up: number) => passable(blockAt(x, y + up, z));
  return open(1) && (open(0) || open(2));
};

const key = (x: number, z: number) => `${x},${z}`;

/** 始まりから歩いて行けるところ */
const reach = (starts: ReadonlyArray<Point>, y: number, [left, top, width, height]: Box): ReadonlySet<string> => {
  const seen = new Set(starts.map(([x, z]) => key(x, z)));
  const queue = [...starts];
  for (let at = queue.shift(); at; at = queue.shift()) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, z] = [at[0] + dx, at[1] + dz];
      if (x < left || z < top || x >= left + width || z >= top + height || seen.has(key(x, z)) || !walkable(x, y, z)) continue;
      seen.add(key(x, z));
      queue.push([x, z]);
    }
  }
  return seen;
};

/** マスの集まりの輪郭。マスごとに四角を描くと、間に細いすき間が見えてしまう */
const outline = (cells: ReadonlySet<string>): string => {
  const edges = new Map<string, Point[]>();
  const edge = (from: Point, to: Point) => edges.set(key(...from), [...(edges.get(key(...from)) ?? []), to]);
  for (const cell of cells) {
    const [x = 0, z = 0] = cell.split(",").map(Number);
    if (!cells.has(key(x, z - 1))) edge([x, z], [x + 1, z]);
    if (!cells.has(key(x + 1, z))) edge([x + 1, z], [x + 1, z + 1]);
    if (!cells.has(key(x, z + 1))) edge([x + 1, z + 1], [x, z + 1]);
    if (!cells.has(key(x - 1, z))) edge([x, z + 1], [x, z]);
  }
  let path = "";
  for (const [start, ends] of edges) {
    while (ends.length > 0) {
      const [x = 0, z = 0] = start.split(",").map(Number);
      const loop: Point[] = [[x, z]];
      for (let to = ends.pop(); to; to = edges.get(key(...to))?.pop()) {
        const [a, b] = [loop.at(-2), loop.at(-1)!];
        // まっすぐ続くところは、1 本の線にまとめる
        if (a && (a[0] === b[0]) === (b[0] === to[0])) loop.pop();
        loop.push(to);
      }
      path += `M${loop.slice(0, -1).map((point) => point.join(" ")).join("L")}z`;
    }
  }
  return path;
};

const fill = (name: string, cells: ReadonlySet<string>) => `<path class="${name}" d="${outline(cells)}"/>`;

/** 条件に合うマスを集める */
const cellsIn = ([left, top, width, height]: Box, match: (x: number, z: number) => boolean): ReadonlySet<string> => {
  const cells = new Set<string>();
  for (let z = top; z < top + height; z++) for (let x = left; x < left + width; x++) if (match(x, z)) cells.add(key(x, z));
  return cells;
};

/** 床と、そのまわりの壁 */
const rooms = (floor: ReadonlySet<string>, box: Box, name = "map-wall") =>
  fill("map-floor", floor) +
  fill(
    name,
    cellsIn(box, (x, z) => !floor.has(key(x, z)) && [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => floor.has(key(x + dx, z + dz))))),
  );

/* ---------- 印と文字 ---------- */

const rect = (name: string, x: number, z: number, width: number, height: number, round = 0) =>
  `<rect class="${name}" x="${x}" y="${z}" width="${width}" height="${height}"${round ? ` rx="${round}"` : ""}/>`;

const text = (name: string, value: string, x: number, z: number, size: number, anchor: "start" | "middle" | "end" = "middle") =>
  `<text class="${name}" x="${x}" y="${z}" style="font-size:${size}px" text-anchor="${anchor}" dominant-baseline="central">${escape(value)}</text>`;

const line = (name: string, points: ReadonlyArray<Point>) => `<path class="${name}" d="M${points.map((point) => point.join(" ")).join("L")}"/>`;

/** 向いている方へ、とがった三角 */
const head = (name: string, [x, z]: Point, [dx, dz]: Point, size: number) =>
  `<path class="${name}" transform="translate(${x} ${z}) rotate(${Math.round((Math.atan2(dz, dx) * 180) / Math.PI)})" d="M${size} 0L${-size * 0.7} ${size}V${-size}z"/>`;

/** 道順。長い区間のまんなかに、進む向きを付ける。other: もう 1 通りの道順なので、色を変える */
const way = (points: ReadonlyArray<Point>, size: number, other = false) =>
  `<g${other ? ' class="lab-other"' : ""} style="--size:${size}">${line("lab-route", points)}${points
    .slice(1)
    .map((to, i) => {
      const from = points[i]!;
      const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
      return Math.hypot(dx, dz) < size * 5 ? "" : head("lab-route-head", [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], [dx, dz], size);
    })
    .join("")}</g>`;

/** 始まりとゴールの丸 */
const spot = ([x, z]: Point, size: number, name = "lab-spot") => `<circle class="${name}" cx="${x}" cy="${z}" r="${size}"/>`;

/** 丸で囲んだ番号 */
const badge = (value: string, [x, z]: Point, size: number) => `${spot([x, z], size, "map-badge")}${text("map-badge-name", value, x, z, size * 1.35)}`;

const sign = ([x, z]: Point, size: number) =>
  `<path class="map-sign" d="M${x - size} ${z - size * 0.9}h${size * 2}v${size * 1.2}h${-size * 0.8}v${size * 0.7}h${-size * 0.4}v${-size * 0.7}h${-size * 0.8}z"/>`;

const svg = ([x, z, width, height]: Box, label: string, parts: ReadonlyArray<string>, { max = 560, wall }: { max?: number; wall?: string } = {}) =>
  `<svg viewBox="${x} ${z} ${width} ${height}" role="img" aria-label="${escape(label)}" style="max-width:${max}px${wall ? `;--wall:${wall}` : ""}">${parts.join("")}</svg>`;

const figure = (title: string, note: string, body: string) =>
  `<figure class="labyrinth-figure"><figcaption><b>${escape(title)}</b>${note ? ` ${escape(note)}` : ""}</figcaption>${body}</figure>`;

/** 図の中の印の説明 */
const legend = (marks: ReadonlyArray<readonly [mark: string, label: string]>) =>
  `<ul class="labyrinth-legend">${marks.map(([mark, label]) => `<li><svg viewBox="0 0 6 6" aria-hidden="true">${rect("map-floor", 0, 0, 6, 6)}${mark}</svg>${escape(label)}</li>`).join("")}</ul>`;

const panels = (items: ReadonlyArray<readonly [title: string, body: string]>) =>
  `<div class="labyrinth-panels">${items.map(([title, body]) => `<div><h4>${escape(title)}</h4>${body}</div>`).join("")}</div>`;

const WALLS = { sand: "#d8c08a", leaf: "#4d7c3a", wood: "#b98a5a", stone: "#8d9aa8" };

/* ---------- 0F 砂漠の遺跡 ---------- */

/** 天井のシーランタン 3 つの並びと、さす向き */
const ARROWS: ReadonlyArray<readonly [cells: ReadonlyArray<Point>, to: Point]> = [
  [[[0, 0], [1, 1], [0, 2]], [1, 0]],
  [[[0, 0], [2, 0], [1, 1]], [0, 1]],
  [[[1, 0], [0, 1], [1, 1]], [1, 1]],
  [[[0, 0], [1, 0], [0, 1]], [-1, -1]],
];

const desertArrows = (t: Translate) =>
  figure(
    t("天井のランタンの読み方", "How to read the lanterns on the ceiling", "Kiel legi la lanternojn sur la plafono"),
    t("3 つのシーランタンが、矢じりの形に並んでいる。とがった方へ進む", "Three sea lanterns form an arrowhead. Go the way it points", "Tri marlanternoj formas sagopinton. Iru tien, kien ĝi montras"),
    svg(
      [0, 0, 39, 8],
      t("ランタンの並びと、さす向き", "Lantern patterns and the direction each points", "Lanternaj formoj kaj la direkto, kiun ĉiu montras"),
      ARROWS.map(([cells, to], i) => {
        const left = i * 10;
        const width = Math.max(...cells.map(([x]) => x)) + 1;
        const height = Math.max(...cells.map(([, z]) => z)) + 1;
        const size = 1.5;
        return [
          rect("lab-ceiling", left, 0, 9, 8, 0.6),
          ...cells.map(([x, z]) => rect("lab-lantern", left + 2.9 - (width * size) / 2 + x * size, 4 - (height * size) / 2 + z * size, size * 0.94, size * 0.94, 0.15)),
          line("lab-route", [[left + 6.9 - to[0] * 1.1, 4 - to[1] * 1.1], [left + 6.9 + to[0] * 0.6, 4 + to[1] * 0.6]]),
          head("lab-route-head", [left + 6.9 + to[0] * 0.8, 4 + to[1] * 0.8], to, 0.9),
        ].join("");
      }),
    ),
  );

const DESERT: Box = [-1, -2, 70, 68];
const DESERT_FLOOR = 63;
/** 窓のある壁 (z = 29) は越えられないので、噴水の部屋の西の端を通って北へ出る */
const DESERT_ROUTE: ReadonlyArray<Point> = [
  [3, 48.5], [9.5, 48.5], [9.5, 57.5], [21.5, 57.5], [21.5, 46.5], [14.5, 46.5], [14.5, 44.5], [9.5, 44.5], [9.5, 31.5], [21.5, 31.5], [21.5, 26.5], [11.5, 26.5], [11.5, 7.5], [18.5, 7.5], [18.5, 15.5], [25.5, 15.5],
  [25.5, 7.5], [30.5, 7.5], [30.5, 2.5], [35.5, 2.5], [35.5, 0.5], [40.5, 0.5], [40.5, 2.5], [44.5, 2.5], [44.5, 4.5], [48.5, 4.5], [48.5, 12.5], [53.5, 12.5], [53.5, 15.5], [56.5, 15.5], [56.5, 10.5], [61.5, 10.5],
  [61.5, 1.5], [65.5, 1.5], [65.5, 10.5], [66.5, 10.5], [66.5, 17.5], [64.5, 17.5], [64.5, 22.5], [66.5, 22.5], [66.5, 26.5], [64.5, 26.5], [64.5, 33.5], [66.5, 33.5], [66.5, 37.5], [65.5, 37.5], [65.5, 42.5], [61.5, 42.5],
  [61.5, 41.5], [57.5, 41.5], [57.5, 43.5], [53.5, 43.5], [53.5, 37.5], [58.5, 37.5], [58.5, 34.5], [53.5, 34.5], [53.5, 30.5], [49.5, 30.5], [49.5, 37.5], [44.5, 37.5], [44.5, 42.5], [45.5, 42.5], [45.5, 51.5], [49.5, 51.5],
  [49.5, 58.5], [53.5, 58.5], [53.5, 54.5], [57.5, 54.5], [57.5, 62.5], [52.5, 62.5], [52.5, 63.5], [45.5, 63.5], [45.5, 59.5], [40.5, 59.5], [40.5, 58.5], [36.5, 58.5], [36.5, 57.5],
];
/** もう 1 通りの道順。ゴールの手前で分かれて西へ回り、また合流する。こちらにも天井の矢印がある */
const DESERT_WEST: ReadonlyArray<Point> = [
  [45.5, 45.5], [39.5, 45.5], [39.5, 48.5], [35.5, 48.5], [35.5, 51.5], [30.5, 51.5], [30.5, 57.5], [25.5, 57.5], [25.5, 61.5], [26.5, 61.5], [26.5, 63.5], [31.5, 63.5], [31.5, 61.5], [35.5, 61.5], [35.5, 62.5], [40.5, 62.5], [40.5, 63.5], [45.5, 63.5],
];

/** 低い通路との間の壁にある、窓の下の段。通路からは 1.5 ブロックの高さがあって上れないので、地図では壁にする */
const desertSill = (x: number, z: number) =>
  blockAt(x, DESERT_FLOOR, z)?.k === "f" && [-1, 1].some((dz) => !blockAt(x, DESERT_FLOOR, z + dz) && blockAt(x, DESERT_FLOOR - 1, z + dz)?.n === "sandstone_slab");

const ceilingLantern = (x: number, z: number) => {
  for (let y = DESERT_FLOOR + 2; y < DESERT_FLOOR + 10; y++) {
    const block = blockAt(x, y, z);
    if (block?.k === "f") return block.n === "sea_lantern";
  }
  return false;
};

const desertMap = (t: Translate) => {
  const floor = reach([[3, 48], [9, 57]], DESERT_FLOOR, DESERT);
  // 西の壁 (x = 7) の外は、入口の小屋だけを描く
  const maze: ReadonlySet<string> = new Set([...floor].filter((cell) => {
    const [x = 0, z = 0] = cell.split(",").map(Number);
    return z >= 0 && z < 64 && (x > 7 || (x >= 1 && z >= 47 && z <= 50)) && !desertSill(x, z);
  }));
  return figure(
    t("0F の地図と道順", "Map of 0F and the route", "Mapo de 0F kaj la vojo"),
    t("水色の点が、天井のシーランタン。矢印のとおりに進むと、噴水の部屋の西の端から北へ出て、外側を回る。ゴールの手前で道が 2 つに分かれるが、どちらからでも行ける", "The pale dots are the sea lanterns on the ceiling. Following the arrows takes you north from the west edge of the fountain room and around the outside. The way splits in two before the goal, and either one gets you there", "La helaj punktoj estas la marlanternoj sur la plafono. Laŭ la sagoj vi iras norden de la okcidenta rando de la fontana ĉambro kaj ĉirkaŭ la ekstero. Antaŭ la celo la vojo dividiĝas en du, kaj ambaŭ kondukas tien"),
    svg(
      DESERT,
      t("0F 砂漠の遺跡の地図。入口からゴールまでの 2 通りの道順", "Map of 0F Desert Ruins with the two routes from the entrance to the goal", "Mapo de 0F Dezertaj Ruinoj kun la du vojoj de la enirejo ĝis la celo"),
      [
        rooms(maze, DESERT),
        fill("map-water", cellsIn([26, 29, 7, 6], (x, z) => maze.has(key(x, z)) && blockAt(x, DESERT_FLOOR + 1, z)?.k === "w")),
        fill("lab-lantern-dim", cellsIn(DESERT, (x, z) => maze.has(key(x, z)) && ceilingLantern(x, z))),
        way(DESERT_WEST, 0.8, true),
        way(DESERT_ROUTE, 0.8),
        spot(DESERT_ROUTE[0]!, 1.2),
        text("lab-label", t("入口", "Entrance", "Enirejo"), -0.4, 44, 2.7, "start"),
        text("lab-label", t("噴水", "Fountain", "Fontano"), 30, 27.2, 2.7),
        spot([36.5, 55.5], 1.2, "lab-goal"),
        text("lab-label", t("1F へ", "To 1F", "Al 1F"), 38.6, 55.5, 2.7, "start"),
      ],
      { wall: WALLS.sand, max: 640 },
    ) +
      legend([
        [way([[1, 3], [5, 3]], 1.4), t("東へ回る道順", "eastern route", "orienta vojo")],
        [way([[1, 3], [5, 3]], 1.4, true), t("西へ回る道順", "western route", "okcidenta vojo")],
      ]),
  );
};

/* ---------- 1F 草木生い茂る森 ---------- */

/** 崖の上の出口までの、足場の例。[x, 足の高さ, z] */
const FOREST_STEPS: ReadonlyArray<readonly [x: number, y: number, z: number]> = [
  [36, 69, 69], [35, 70, 70], [35, 71, 72], [32, 72, 72], [30, 73, 70], [30, 74, 69], [29, 75, 69], [28, 76, 69], [26, 76, 69], [24, 76, 67],
];
const FOREST_GROUND = 69;

/** 77 より低いところで、いちばん高い足場の高さ */
const standing = (x: number, z: number) => {
  for (let y = 77; y > FOREST_GROUND; y--) if (!passable(blockAt(x, y - 1, z)) && passable(blockAt(x, y, z)) && passable(blockAt(x, y + 1, z))) return y;
  return FOREST_GROUND;
};

const photo = (name: string, size: readonly [width: number, height: number], [x, z, radius]: readonly [x: number, z: number, radius: number], alt: string) =>
  `<div class="labyrinth-photo"><img src="/assets/${name}.webp" alt="${escape(alt)}" width="${size[0]}" height="${size[1]}" loading="lazy" decoding="async"><svg viewBox="0 0 ${size[0]} ${size[1]}" aria-hidden="true"><circle class="lab-ring" cx="${x}" cy="${z}" r="${radius}"/></svg></div>`;

const forestMap = (t: Translate) => {
  const box: Box = [22, 65, 22, 13];
  const inside = (x: number, z: number) => x >= 23 && z >= 67;
  const heights = [[70, 71], [72, 73], [74, 75], [76, 77]] as const;
  const path = FOREST_STEPS.map(([x, , z]): Point => [x + 0.5, z + 0.5]);
  return figure(
    t("出口は、入ってすぐ右の崖の上", "The exit is on top of the cliff to the right of the entrance", "La elirejo estas sur la klifo dekstre de la enirejo"),
    "",
    panels([
      [t("入り口から見たところ", "Seen from the entrance", "Vidate de la enirejo"), photo("giant-labyrinth-1f-cliff", [960, 540], [518, 262, 62], t("森の入り口から右を見たところ。奥の角に、たいまつの立つ土の崖がある", "Looking right from the forest entrance. In the far corner stands an earthen cliff with torches on top", "Rigardo dekstren de la arbara enirejo. En la fora angulo staras tera klifo kun torĉoj supre"))],
      [t("崖の上の出口", "The exit on top of the cliff", "La elirejo sur la klifo"), photo("giant-labyrinth-1f-exit", [600, 338], [238, 166, 48], t("崖の上の壁に、人が通れる穴が開いている", "On top of the cliff there is a hole in the wall, big enough to walk through", "Sur la klifo estas truo en la muro, sufiĉe granda por trairi"))],
      [
        t("上り方の例。数字は地面からの高さで、明るいほど高い", "One way up. Numbers are heights above the ground; brighter means higher", "Unu vojo supren. La nombroj estas altoj super la tero; pli hela signifas pli alta"),
        svg(
          box,
          t("森の北西の角を上から見た地図。低木と木の上を伝って崖へ上る道", "Map of the north-west corner of the forest, with a way up the cliff over bushes and trees", "Mapo de la nordokcidenta angulo de la arbaro, kun vojo supren al la klifo sur arbustoj kaj arboj"),
          [
            fill("map-wall", cellsIn(box, (x, z) => !inside(x, z) && !(z < 67 && ((x >= 38 && x <= 41) || x === 24)))),
            fill("lab-ground", cellsIn(box, (x, z) => inside(x, z) || (z < 67 && ((x >= 38 && x <= 41) || x === 24)))),
            ...heights.map(([low, high], i) => fill(`lab-height-${i + 1}`, cellsIn(box, (x, z) => inside(x, z) && standing(x, z) >= low && standing(x, z) <= high))),
            way([[40, 66], [40, 69.5], ...path, [24.5, 65.6]], 0.26),
            ...path.slice(1).map((point, i) => badge(String(FOREST_STEPS[i + 1]![1] - FOREST_GROUND), point, 0.46)),
            text("lab-label", t("入り口", "Entrance", "Enirejo"), 40, 65.7, 0.85),
            text("lab-label", t("出口", "Exit", "Elirejo"), 26.8, 65.7, 0.85),
          ],
          { wall: WALLS.leaf },
        ),
      ],
    ]),
  );
};

/* ---------- 2F 材木屋敷 ---------- */

interface Animal {
  letter: string;
  name: readonly [ja: string, en: string, eo: string];
  /** 看板に書かれている種類 */
  kind: readonly [ja: string, en: string, eo: string];
  /** 体長 [m] */
  size: number;
  /** 部屋のまんなか */
  at: Point;
}

/** 体の小さい順 */
export const ANIMALS: ReadonlyArray<Animal> = [
  { letter: "c", name: ["ハチ", "Bee", "Abelo"], kind: ["ウォレス・ジャイアント・ビー", "Wallace's giant bee", "Giganta abelo de Wallace"], size: 0.06, at: [43, 7.5] },
  { letter: "r", name: ["ニワトリ", "Chicken", "Koko"], kind: ["ブラマ", "Brahma", "Bramao"], size: 1, at: [43.5, 36] },
  { letter: "e", name: ["うさぎ", "Rabbit", "Kuniklo"], kind: ["ジャイアント・ラビットのダリウス", "Darius the giant rabbit", "Dario, la giganta kuniklo"], size: 1.2, at: [59.5, 22] },
  { letter: "a", name: ["鮭", "Salmon", "Salmo"], kind: ["キングサーモン", "King salmon", "Reĝa salmo"], size: 1.47, at: [52, 8] },
  { letter: "t", name: ["羊", "Sheep", "Ŝafo"], kind: ["アルガリ", "Argali", "Argalo"], size: 2, at: [33, 7.5] },
  { letter: "u", name: ["豚", "Pig", "Porko"], kind: ["ビッグ・ビル", "Big Bill", "Big Bill"], size: 2.74, at: [31.5, 35] },
  { letter: "r", name: ["牛", "Cow", "Bovo"], kind: ["ホルスタイン", "Holstein", "Holŝtejna bovo"], size: 4, at: [59.5, 10] },
  { letter: "e", name: ["イルカ", "Dolphin", "Delfeno"], kind: ["5 m より大きいものはクジラ", "anything longer than 5 m is a whale", "pli ol 5 m estas baleno"], size: 5, at: [52, 36] },
  { letter: "s", name: ["イカ", "Squid", "Kalmaro"], kind: ["ダイオウイカ", "Giant squid", "Giganta kalmaro"], size: 18, at: [59.5, 34.5] },
];

/** 部屋に 1 枚ずつある、文字の看板 */
const letterSigns = signs.filter(([, y, , , , lines]) => y > 76 && y < 79 && /^[a-z]$/.test(lines[1] ?? "") && /^=+$/.test(lines[2] ?? ""));

const WOOD: Box = [20, 0, 45, 48];

const animalRooms = (t: Translate) => {
  const wall = cellsIn(WOOD, (x, z) => x >= 21 && z >= 1 && x <= 63 && z <= (x <= 37 ? 46 : 41) && blockAt(x, 79, z)?.k === "f" && !/_door$/.test(blockAt(x, 76, z)?.n ?? "") && !passable(blockAt(x, 78, z)) && !passable(blockAt(x, 76, z)));
  return figure(
    t("2F の動物の部屋", "The animal rooms on 2F", "La bestaj ĉambroj en 2F"),
    t("9 つの部屋に 1 枚ずつ、文字の看板がある", "Each of the nine rooms has one sign with a letter", "En ĉiu el la naŭ ĉambroj estas unu ŝildo kun litero"),
    svg(
      WOOD,
      t("動物の部屋の並び", "Layout of the animal rooms", "Aranĝo de la bestaj ĉambroj"),
      [
        rect("map-floor", 21, 1, 42, 41),
        rect("map-floor", 21, 41, 17, 6),
        fill("map-wall", wall),
        ...ANIMALS.map(({ name, at: [x, z] }) => text("lab-label", t(...name), x, z, 2)),
        text("lab-label", t("階段", "Stairs", "Ŝtuparo"), 43.8, 21.9, 1.6),
        ...letterSigns.map(([x, , z]) => sign([x, z], 0.8)),
      ],
      { wall: WALLS.wood },
    ) + legend([[sign([3, 3], 1.8), t("文字の看板", "sign with a letter", "ŝildo kun litero")]]),
  );
};

const animalSizes = (t: Translate) => {
  const largest = Math.max(...ANIMALS.map(({ size }) => size));
  return figure(
    t("小さい順に並べると creatures", "Sorted from smallest to largest: creatures", "Ordigite de la plej malgranda: creatures"),
    t("世界最大の体長", "The longest on record", "La plej granda korpolongo"),
    `<ol class="labyrinth-sizes">${ANIMALS.map(({ letter, name, kind, size }) => `<li><b class="labyrinth-letter">${letter}</b><span class="labyrinth-size-name">${escape(t(...name))} <small>${escape(t(...kind))}</small></span><span class="labyrinth-size"><i style="width:${((size / largest) * 100).toFixed(1)}%"></i>${size} m</span></li>`).join("")}</ol>`,
  );
};

const WOOD_FLOOR = 81;
const WOOD_ROUTE: ReadonlyArray<Point> = [
  [50.5, 22.5], [57.5, 22.5], [57.5, 27.5], [44.5, 27.5], [44.5, 32.5], [35.5, 32.5], [35.5, 40.5], [33.5, 40.5], [33.5, 38.5], [29.5, 38.5], [29.5, 26.5], [24.5, 26.5], [24.5, 20.5], [27.5, 20.5], [27.5, 18.5], [24.5, 18.5],
  [24.5, 9.5], [25.5, 9.5], [25.5, 4.5], [40.5, 4.5], [40.5, 8.5], [41.5, 8.5], [41.5, 12.5], [43.5, 12.5], [43.5, 10.5], [49.5, 10.5], [49.5, 9.5], [55.5, 9.5], [55.5, 13.5], [51.5, 13.5], [51.5, 17.5], [48.5, 17.5], [48.5, 19.5],
];
const ATTIC_FLOOR = 85;
/** はしごを上ったところから、屋根の段を下りるまで */
const ATTIC_START: Point = [48.5, 19.5];
const ATTIC_ROUTE: ReadonlyArray<Point> = [[52.5, 19.5], [55.5, 19.5], [55.5, 38.5], [28.5, 38.5], [28.5, 40]];

const doorsIn = (floor: ReadonlySet<string>, y: number) => fill("map-door", new Set([...floor].filter((cell) => {
  const [x = 0, z = 0] = cell.split(",").map(Number);
  return /_door$/.test(blockAt(x, y, z)?.n ?? "");
})));

const woodMaze = (t: Translate) => {
  const floor = reach([[50, 22]], WOOD_FLOOR, [20, 3, 41, 39]);
  const roof = cellsIn([26, 4, 35, 37], (x, z) => !passable(blockAt(x, ATTIC_FLOOR, z)) || !passable(blockAt(x, ATTIC_FLOOR + 1, z)));
  const lower: Box = [19, 2, 43, 41];
  const upper: Box = [22, 2, 41, 54];
  const size = 2;
  return figure(
    t("2F の迷路の道順", "The route through the 2F maze", "La vojo tra la labirinto de 2F"),
    "",
    panels([
      [
        t("迷路", "The maze", "La labirinto"),
        svg(
          lower,
          t("2F の迷路の地図と道順", "Map of the 2F maze with the route", "Mapo de la labirinto de 2F kun la vojo"),
          [
            rooms(floor, lower),
            doorsIn(floor, WOOD_FLOOR),
            way(WOOD_ROUTE, 0.55),
            spot(WOOD_ROUTE[0]!, 0.9),
            spot(WOOD_ROUTE.at(-1)!, 0.9, "lab-goal"),
            badge("1", [57.5, 22.5], 1.15),
            text("lab-label", t("スタート", "Start", "Starto"), 51, 24.9, size),
            text("lab-label", t("はしご", "Ladder", "Ŝtupetaro"), 47, 19.5, size, "end"),
          ],
          { wall: WALLS.wood },
        ),
      ],
      [
        t("はしごの上の部屋", "The room above the ladder", "La ĉambro super la ŝtupetaro"),
        svg(
          upper,
          t("四角錐の形の天井がある部屋の地図と道順", "Map of the room with the pyramid-shaped ceiling, with the route", "Mapo de la ĉambro kun piramidforma plafono, kun la vojo"),
          [
            rooms(cellsIn(upper, (x, z) => (x >= 26 && x <= 60 && z >= 4 && z <= 40) || (x >= 28 && x <= 36 && z >= 48 && z <= 53) || (x >= 24 && x <= 27 && (z === 50 || z === 51)) || ((x === 36 || x === 37) && z > 40 && z < 48)), upper),
            fill("lab-roof", roof),
            rect("lab-opening", 36, 41, 2, 7),
            way([ATTIC_START, ...ATTIC_ROUTE], 0.55),
            way([[28.5, 39.6], [37, 39.6], [37, 51], [24.5, 51]], 0.55),
            spot(ATTIC_START, 0.9),
            badge("2", [28.5, 40], 1.15),
            text("lab-label", t("レバー", "Lever", "Levilo"), 28, 36.6, size, "start"),
            text("lab-label", t("壁が開く", "Wall opens", "Muro malfermiĝas"), 39.2, 44.6, size, "start"),
            text("lab-label", t("3F へ", "To 3F", "Al 3F"), 23, 46.4, size, "start"),
          ],
          { wall: WALLS.wood },
        ),
      ],
    ]),
  );
};

/* ---------- 3F 上森のアスレチック ---------- */

const parkourMap = (t: Translate) => {
  const box: Box = [18, 64, 41, 40];
  const block = (x: number, z: number, from: number, to: number) => {
    for (let y = from; y <= to; y++) if (!passable(blockAt(x, y, z))) return true;
    return false;
  };
  const courses: ReadonlyArray<readonly [label: string, z: number]> = [
    [t("初級", "Easy", "Facila"), 71.5],
    [t("中級", "Medium", "Meza"), 80.5],
    [t("上級", "Hard", "Malfacila"), 94.5],
  ];
  return figure(
    t("3F のコース", "The courses on 3F", "La vojoj en 3F"),
    t("左から右へ渡る。どのコースも、着くところは同じ", "Cross from left to right. All three end at the same place", "Transiru de maldekstre dekstren. Ĉiuj tri finiĝas en la sama loko"),
    svg(
      box,
      t("3F のアスレチックの足場の地図", "Map of the platforms of the 3F parkour", "Mapo de la platformoj de la parkuro en 3F"),
      [
        rect("map-wall", 19, 65, 39, 34),
        rect("map-hole", 20, 66, 37, 32),
        rect("lab-platform", 20, 66, 3, 32),
        rect("lab-platform", 54, 66, 3, 38),
        ...courses.map(([, z]) => rect("lab-lane", 23, z - 3, 31, 6, 0.6)),
        fill("lab-platform", cellsIn([23, 67, 31, 31], (x, z) => block(x, z, 88, 93))),
        ...courses.map(([label, z]) => text("lab-label", label, 24, z - 4.2, 1.8, "start")),
        head("lab-route-head", [55.5, 101], [0, 1], 0.9),
        text("lab-label", t("4F へ", "To 4F", "Al 4F"), 52.8, 101, 1.8, "end"),
        text("lab-label", t("スタート", "Start", "Starto"), 21.5, 100.6, 1.8),
      ],
      { wall: WALLS.stone },
    ),
  );
};

/* ---------- 4F 水音響く神殿 ---------- */

const TEMPLE_FLOOR = 102;
export const TEMPLE_ROUTES: ReadonlyArray<ReadonlyArray<Point>> = [
  [[48, 84], [48, 59], [33, 59], [33, 41], [40.5, 41], [40.5, 48.5]],
  [[40.5, 48.5], [40.5, 50], [57, 50], [57, 32], [42, 32], [42, 19], [15, 19], [15, 34.5], [10.5, 34.5], [10.5, 8], [31.5, 8], [31.5, 3.5]],
];
/** 滝の裏の穴。1 つめは立って通れ、2 つめはしゃがんで通る。[x, z, 穴の向きが南北か] */
const TEMPLE_GAPS: ReadonlyArray<readonly [x: number, z: number, vertical: boolean]> = [[40.5, 45, true], [11.5, 34.5, false]];

const templeMap = (t: Translate, part: 0 | 1, box: Box) => {
  const floor = reach([[48, 78], [40, 48], [10, 20]], TEMPLE_FLOOR, [8, 1, 54, 105]);
  const inBox: ReadonlySet<string> = new Set([...floor].filter((cell) => {
    const [x = 0, z = 0] = cell.split(",").map(Number);
    return x >= box[0] && z >= box[1] && x < box[0] + box[2] && z < box[1] + box[3];
  }));
  const [x, z, vertical] = TEMPLE_GAPS[part]!;
  const route = TEMPLE_ROUTES[part]!;
  const size = 2.2;
  const behind: ReadonlyArray<Point> = vertical ? [[x, z - 2.4], [x, z + 2.4]] : [[x - 1.6, z], [x + 1.6, z]];
  return svg(
    box,
    part === 0
      ? t("4F の地図。入り口から 1 つめの滝まで", "Map of 4F, from the entrance to the first waterfall", "Mapo de 4F, de la enirejo ĝis la unua akvofalo")
      : t("4F の地図。1 つめの滝の裏から、氷塊の部屋まで", "Map of 4F, from behind the first waterfall to the ice block room", "Mapo de 4F, de malantaŭ la unua akvofalo ĝis la ĉambro de la glaciblokoj"),
    [
      rooms(inBox, box),
      // 床の水より上にある水は、滝
      fill("map-water", cellsIn(box, (a, b) => inBox.has(key(a, b)) && blockAt(a, TEMPLE_FLOOR + 1, b)?.k === "w")),
      way(route, 0.75),
      line("map-behind lab-behind", behind),
      spot(route[0]!, 1.2),
      spot(route.at(-1)!, 1.2, "lab-goal"),
      vertical ? spot([x, 43.5], 2.3, "lab-ring") : spot([x + 0.9, z], 2.3, "lab-ring"),
      ...(part === 0
        ? [text("lab-label", t("入り口から", "From the entrance", "De la enirejo"), 44.4, 84, size, "end"), text("lab-label", t("この滝の裏", "Behind this waterfall", "Malantaŭ ĉi tiu"), 40.5, 51.4, size)]
        : [
            text("lab-label", t("1 つめの滝の裏", "Behind the first one", "Malantaŭ la unua"), 41, 53.2, size),
            text("lab-label", t("この滝の裏", "Behind this waterfall", "Malantaŭ ĉi tiu"), 19, 37.6, size, "start"),
            text("lab-label", t("水の柱を上って氷塊の部屋へ", "Up the water column to the ice", "Supren laŭ la akvokolono al la glacio"), 31.5, 11.4, size),
          ]),
    ],
    { wall: WALLS.stone },
  );
};

const templeLegend = (t: Translate, part: 0 | 1) =>
  legend([
    [rect("map-water", 2.2, 2.2, 1.6, 1.6), t("滝", "waterfall", "akvofalo")],
    [line("map-behind lab-behind", [[0.6, 3], [5.4, 3]]), part === 0 ? t("滝の裏の通り道", "way behind the waterfall", "vojo malantaŭ la akvofalo") : t("しゃがんで通る穴", "hole to sneak through", "truo por kaŭre trairi")],
  ]);

const templeFirst = (t: Translate) =>
  figure(
    t("1 つめの滝", "The first waterfall", "La unua akvofalo"),
    t("最初の十字路を右、次も右。滝が 6 つある通路の、手前の右側", "Right at the first crossroads, then right again. In the passage with six waterfalls, it is the nearest one on the right", "Dekstren ĉe la unua vojkruco, poste denove dekstren. En la koridoro kun ses akvofaloj ĝi estas la plej proksima dekstre"),
    templeMap(t, 0, [8, 36, 47, 50]) + templeLegend(t, 0),
  );

const templeSecond = (t: Translate) =>
  figure(
    t("2 つめの滝", "The second waterfall", "La dua akvofalo"),
    t("最初の T 字路を左。道なりに進んだ先の、右側の奥", "Left at the first T-junction. Follow the passage; it is at the far end on the right", "Maldekstren ĉe la unua T-kruco. Sekvu la koridoron; ĝi estas ĉe la fora fino dekstre"),
    templeMap(t, 1, [8, 0, 54, 56]) + templeLegend(t, 1),
  );

/** 氷塊の、いちばん上の段の高さ */
const ICE_TOP = 117;
/** 上から数えた段の、氷塊の位置 */
export const iceLayer = (n: number): ReadonlySet<string> => cellsIn([22, 18, 24, 20], (x, z) => blockAt(x, ICE_TOP - n, z)?.n === "packed_ice");
const ICE_LAYERS = Array.from({ length: 9 }, (_, i) => iceLayer(i));

const iceTop = (t: Translate) =>
  figure(
    t("上から 3 段を、1 段ずつ上から見たところ", "The top three layers, each seen from above", "La tri supraj tavoloj, ĉiu vidata de supre"),
    "",
    svg(
      [0, 0, 36, 13],
      t("1 段めは 1 個、2 段めは 13 個、3 段めは 25 個", "Layer 1 has 1 block, layer 2 has 13 and layer 3 has 25", "La unua tavolo havas 1 blokon, la dua 13 kaj la tria 25"),
      ICE_LAYERS.slice(0, 3).flatMap((cells, i) => {
        // 段のまんなかを、枠のまんなかに合わせる
        const points = [...cells].map((cell) => cell.split(",").map(Number));
        const middle = (axis: 0 | 1) => (Math.min(...points.map((point) => point[axis]!)) + Math.max(...points.map((point) => point[axis]!)) + 1) / 2;
        const [x, z] = [middle(0), middle(1)];
        return [
          rect("map-floor", i * 12.3, 0, 11.4, 13, 0.5),
          ...points.map(([a = 0, b = 0]) => rect("lab-ice", i * 12.3 + 5.7 + a - x + 0.05, 4.9 + b - z + 0.05, 0.9, 0.9, 0.1)),
          text("lab-label", t(`${i + 1} 段め: ${cells.size} 個`, `Layer ${i + 1}: ${cells.size}`, `Tavolo ${i + 1}: ${cells.size}`), i * 12.3 + 5.7, 11.2, 1.25),
        ];
      }),
    ),
  );

const iceSum = (t: Translate) => {
  const largest = ICE_LAYERS.at(-1)!.size;
  const total = ICE_LAYERS.reduce((sum, { size }) => sum + size, 0);
  return figure(
    t(`1 段ごとに 12 個ずつ増え、全部で ${total} 個`, `Each layer has 12 more, ${total} in all`, `Ĉiu tavolo havas 12 pli, entute ${total}`),
    "",
    `<ol class="labyrinth-ice">${ICE_LAYERS.map(({ size }, i) => `<li><span>${escape(t(`${i + 1} 段め`, `Layer ${i + 1}`, `Tavolo ${i + 1}`))}</span><i style="width:${((size / largest) * 100).toFixed(1)}%"></i><b>${size}</b></li>`).join("")}</ol>`,
  );
};

/* ---------- 5F 空の庭園 ---------- */

/** 向きのある面の順に、東・西・(上・下)・南・北 */
const FACES: ReadonlyArray<Point | undefined> = [[1, 0], [-1, 0], undefined, undefined, [0, 1], [0, -1]];
/** 顔の付いている方。横の面のうち、1 つだけ絵が違う */
const faceOf = (block: PaletteEntry): Point | undefined => {
  const sides = FACES.flatMap((to, i) => (to ? [{ to, tile: JSON.stringify(block.tx?.[i]) }] : []));
  return sides.find(({ tile }) => sides.filter((other) => other.tile === tile).length === 1)?.to;
};

const GARDEN: Box = [10, 16, 45, 69];
/** 芝生の上のかぼちゃ。1 つ下に埋まっているものは、苔のカーペットの下の隠れた明かり */
const PUMPKINS = [...cellsIn(GARDEN, (x, z) => blockAt(x, 121, z)?.n === "jack_o_lantern")].flatMap((cell) => {
  const [x = 0, z = 0] = cell.split(",").map(Number);
  const to = faceOf(blockAt(x, 121, z)!);
  return to ? [{ x, z, to }] : [];
});

/** 向かい合っているかぼちゃの組。間に、横を向いたかぼちゃを挟むこともある */
export const BEAMS: ReadonlyArray<readonly [Point, Point]> = PUMPKINS.flatMap(({ x, z, to: [dx, dz] }) => {
  if (dx + dz < 0) return [];
  for (let n = 1; n < 70; n++) {
    const other = PUMPKINS.find((pumpkin) => pumpkin.x === x + dx * n && pumpkin.z === z + dz * n);
    if (other && other.to[0] === -dx && other.to[1] === -dz) return [[[x, z], [other.x, other.z]] as const];
  }
  return [];
});

const pumpkin = (x: number, z: number, [dx, dz]: Point) => rect("map-pumpkin", x + 0.06, z + 0.06, 0.88, 0.88, 0.15) + head("lab-eye", [x + 0.5 + dx * 0.62, z + 0.5 + dz * 0.62], [dx, dz], 0.42);

const garden = (t: Translate, answer: boolean) => {
  const box: Box = [11, 58, 43, 26];
  return svg(
    box,
    answer
      ? t("向かい合うかぼちゃを線でつなぐと GARDEN になる", "Joining the pumpkins that face each other spells GARDEN", "Kunligi la kukurbojn, kiuj rigardas unu la alian, literumas GARDEN")
      : t("かぼちゃの位置と、顔の向き", "Positions of the pumpkins and the way they face", "Lokoj de la kukurboj kaj la direktoj de iliaj vizaĝoj"),
    [
      rect("lab-lawn", ...box),
      // 階段の上から南を見たときの向きにする
      `<g transform="rotate(180 ${box[0] + box[2] / 2} ${box[1] + box[3] / 2})">`,
      ...(answer ? BEAMS.map(([[ax, az], [bx, bz]]) => line("lab-beam", [[ax + 0.5, az + 0.5], [bx + 0.5, bz + 0.5]])) : []),
      ...PUMPKINS.map(({ x, z, to }) => pumpkin(x, z, to)),
      "</g>",
    ],
    { max: 640 },
  );
};

const gardenMap = (t: Translate) =>
  figure(
    t("庭園の南側のかぼちゃ", "The pumpkins on the south side of the garden", "La kukurboj en la suda flanko de la ĝardeno"),
    t("階段の上から南を見た向きで、南が上。黄色い三角が顔の向き", "Seen from the top of the stairs looking south, so south is up. The yellow triangles show which way they face", "Vidate de la supro de la ŝtuparo al sudo, do sudo estas supre. La flavaj trianguloj montras, kien ili rigardas"),
    garden(t, false),
  );

const gardenSample = (t: Translate) =>
  figure(
    t("目からビームのつなぎ方", "How to join the eye beams", "Kiel kunligi la okulradiojn"),
    t("向かい合う 2 つの間に線を引く。間に、横を向いたかぼちゃがあってもつながる", "Draw a line between two that face each other. The line passes any pumpkin in between that faces another way", "Tiru linion inter du, kiuj rigardas unu la alian. La linio trapasas kukurbon, kiu rigardas alien"),
    svg(
      [0, 0, 24, 5],
      t("向かい合う 2 つのかぼちゃをつなぐ線", "A line joining two pumpkins that face each other", "Linio, kiu kunligas du kukurbojn rigardantajn unu la alian"),
      [rect("lab-lawn", 0, 0, 24, 5, 0.4), line("lab-beam", [[3.5, 2.5], [20.5, 2.5]]), pumpkin(3, 2, [1, 0]), pumpkin(20, 2, [-1, 0]), pumpkin(13, 2, [0, 1])],
      { max: 420 },
    ),
  );

const gardenBeams = (t: Translate) => figure(t("線をつなぐと GARDEN", "The lines spell GARDEN", "La linioj literumas GARDEN"), "", garden(t, true));

/* ---------- B1 地底のマグマ橋 ---------- */

/** 落ちてきたところから、ドアまでに通る順の看板の位置 */
export const BRIDGE_SIGNS: ReadonlyArray<Point> = [
  [33, 52], [33, 42], [25, 42], [15, 42], [15, 35], [15, 26], [22, 26], [22, 33], [36, 33], [36, 25], [44, 25], [44, 35], [46, 42], [46, 51], [39, 51], [39, 59], [46, 59], [46, 69], [36, 69], [36, 63], [29, 63], [19, 63], [19, 70], [27, 70],
];

/** 看板の文字と、天井と床下のランプが光っているか */
export const bridgeSign = ([x, z]: Point) => {
  const letter = signs.find(([a, y, b]) => y > 7 && y < 10 && Math.floor(a) === x && Math.floor(b) === z)?.[5].join("") ?? "";
  const lamp = (low: number, high: number) => {
    for (let y = low; y <= high; y++) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (blockAt(x + dx, y, z + dz)?.n === "redstone_lamp") return blockAt(x + dx, y, z + dz)?.lv !== undefined;
    }
    return;
  };
  return { letter, top: lamp(10, 14), bottom: lamp(4, 8) };
};

/** ランプ 1 つ */
const lamp = (x: number, z: number, on: boolean, size: number) => rect(on ? "map-lamp" : "lab-lamp-off", x - size / 2, z - size / 2, size, size, size * 0.15);

const bridgeSample = (t: Translate) =>
  figure(
    t("橋のそばにある見本", "The sample next to the bridge", "La ekzemplo apud la ponto"),
    t("アメジストがあるのは、上下のランプの片方だけが光っているところ", "The amethyst is only where exactly one of the two lamps is lit", "La ametisto estas nur tie, kie ekzakte unu el la du lampoj lumas"),
    svg(
      [0, 0, 41, 15],
      t("上下のランプの組み合わせ 4 つのうち、片方だけ光っている 2 つにアメジストがある", "Of the four combinations of lamps, the two with exactly one lit have amethyst", "El la kvar kombinoj de lampoj, la du kun ekzakte unu lumanta havas ametiston"),
      [21, 23, 25, 27].map((x, i) => {
        const left = i * 10.5;
        const [top, bottom] = [blockAt(x, 12, 48)?.lv !== undefined, blockAt(x, 6, 48)?.lv !== undefined];
        return [
          rect("lab-stone", left, 0, 9.5, 15, 0.6),
          lamp(left + 4.75, 2.6, top, 2.8),
          lamp(left + 4.75, 12.4, bottom, 2.8),
          blockAt(x, 8, 48)?.n === "amethyst_block" ? rect("lab-amethyst", left + 3.05, 5.8, 3.4, 3.4, 0.3) : rect("lab-empty", left + 3.2, 5.95, 3.1, 3.1, 0.3),
        ].join("");
      }),
      { max: 440 },
    ) +
      legend([
        [lamp(3, 3, true, 3.4), t("光っているランプ", "lit lamp", "lumanta lampo")],
        [lamp(3, 3, false, 3.4), t("消えているランプ", "unlit lamp", "nelumanta lampo")],
        [rect("lab-amethyst", 1.3, 1.3, 3.4, 3.4, 0.3), t("アメジストブロック", "amethyst block", "ametista bloko")],
      ]),
  );

const bridgeMap = (t: Translate) => {
  const box: Box = [12, 22, 38, 55];
  const deck = cellsIn(box, (x, z) => z < 76 && !(z > 43 && z < 50 && x > 17 && x < 30) && (!passable(blockAt(x, 7, z)) || !passable(blockAt(x, 8, z))) && blockAt(x, 7, z)?.e === undefined);
  const size = 1.7;
  return figure(
    t("B1 の看板の順番", "The order of the signs on B1", "La ordo de la ŝildoj en B1"),
    t("落ちてきたところから、ドアまで一本道", "A single path from where you land to the door", "Unu sola vojo de la falloko ĝis la pordo"),
    svg(
      box,
      t("マグマの上の橋と、24 枚の看板の番号", "The bridges over the lava, with the 24 signs numbered", "La pontoj super la lafo, kun la 24 ŝildoj numeritaj"),
      [
        rect("lab-lava", ...box),
        fill("lab-deck", deck),
        ...BRIDGE_SIGNS.map(([x, z], i) => badge(String(i + 1), [x + 0.5, z + 0.5], 1.25)),
        spot([19, 52.5], 1),
        text("lab-label", t("スタート", "Start", "Starto"), 17.6, 55.6, size),
        ...[23, 25].map((x) => rect("lab-amethyst", x, 48, 1, 1)),
        text("lab-label", t("見本", "Sample", "Ekzemplo"), 24.5, 46.4, size),
        rect("map-door", 26, 76, 3, 1),
        text("lab-label", t("ドア", "Door", "Pordo"), 30, 75.4, size, "start"),
      ],
      { max: 460 },
    ),
  );
};

const bridgeAnswer = (t: Translate) => {
  const read = BRIDGE_SIGNS.map(bridgeSign);
  const answer = read.flatMap(({ letter, top, bottom }) => (top === bottom ? [] : [letter])).join("");
  const cell = (on: boolean | undefined) => `<i class="labyrinth-lamp${on ? " on" : ""}"></i>`;
  return figure(
    t(`片方だけ光っている看板を読むと ${answer}`, `Read the signs with exactly one lit lamp: ${answer}`, `Legu la ŝildojn kun ekzakte unu lumanta lampo: ${answer}`),
    t("上の四角が天井のランプ、下の四角が床下のランプ", "The upper square is the lamp on the ceiling and the lower one is the lamp under the floor", "La supra kvadrato estas la lampo sur la plafono kaj la suba estas tiu sub la planko"),
    `<ol class="labyrinth-lamps">${read.map(({ letter, top, bottom }, i) => `<li${top === bottom ? "" : ' class="read"'}><small>${i + 1}</small>${cell(top)}<b>${letter}</b>${cell(bottom)}</li>`).join("")}</ol>`,
  );
};

/* ---------- 6F プリズマリンの迷宮 ---------- */

/** パスワードの文字と、その文字が見つかる仕掛けの出てきた階 */
export const LAST_PASSWORD: ReadonlyArray<readonly [letter: string, floor: string]> = [
  ["t", "5F"], ["h", "2F"], ["a", "4F"], ["n", "B1"], ["k", "2F"], ["y", "3F"], ["o", "3F"], ["u", "5F"], ["f", "1F"], ["o", "0F"], ["r", "1F"], ["p", "4F"], ["l", "B1"], ["a", "4F"], ["y", "2F"], ["i", "B1"], ["n", "4F"], ["g", "0F"],
];

const lastPassword = (t: Translate) =>
  figure(
    t("18 文字と、その仕掛けが最初に出てきた階", "The 18 letters and the floor where each trick first appeared", "La 18 literoj kaj la etaĝo, kie ĉiu artifiko unue aperis"),
    t("上の数字は、看板の [ ] の中の番号", "The numbers on top are the ones in [ ] on the signs", "La supraj nombroj estas tiuj en [ ] sur la ŝildoj"),
    `<ol class="labyrinth-password">${LAST_PASSWORD.map(([letter, floor], i) => `<li><small>${i}</small><b>${letter}</b><span>${floor}</span></li>`).join("")}</ol>`,
  );

const FIGURES = {
  "0f-arrows": desertArrows,
  "0f-map": desertMap,
  "1f-exit": forestMap,
  "2f-rooms": animalRooms,
  "2f-sizes": animalSizes,
  "2f-maze": woodMaze,
  "3f-map": parkourMap,
  "4f-first": templeFirst,
  "4f-second": templeSecond,
  "4f-ice-top": iceTop,
  "4f-ice-sum": iceSum,
  "5f-sample": gardenSample,
  "5f-map": gardenMap,
  "5f-beams": gardenBeams,
  "b1-sample": bridgeSample,
  "b1-map": bridgeMap,
  "b1-answer": bridgeAnswer,
  "6f-password": lastPassword,
} satisfies Record<string, (t: Translate) => string>;

export const FIGURE_NAMES: ReadonlyArray<string> = Object.keys(FIGURES);

/** 道順と、歩き始めるところの足の高さ。テストで、そのとおりに歩けることを確かめる */
export const ROUTES: ReadonlyArray<{ name: string; y: number; points: ReadonlyArray<Point>; gaps?: ReadonlyArray<Point> }> = [
  { name: "0F", y: DESERT_FLOOR, points: DESERT_ROUTE },
  { name: "0F の西へ回る道", y: DESERT_FLOOR, points: DESERT_WEST },
  { name: "2F の迷路", y: WOOD_FLOOR, points: WOOD_ROUTE },
  { name: "2F のはしごの上", y: ATTIC_FLOOR, points: ATTIC_ROUTE },
  ...TEMPLE_ROUTES.map((points, i) => ({ name: `4F の ${i + 1} つめの滝`, y: TEMPLE_FLOOR, points, gaps: TEMPLE_GAPS.map(([x, z]): Point => [x, z]) })),
];

export const labyrinthFigure = (name: string, lang: string): string => {
  const draw = Object.entries(FIGURES).find(([id]) => id === name)?.[1];
  const to: Lang | undefined = LANGS.find((e) => e === lang);
  if (!draw || !to) throw new Error(`巨大迷宮の図 ${name} (${lang}) はありません`);
  return draw((ja, en, eo) => ({ ja, en, eo })[to]);
};
