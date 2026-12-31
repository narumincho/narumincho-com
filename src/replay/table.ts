// 参加者の表。いちばん上の行に時刻、下に参加者ごとの帯。顔は参加者のページへのリンク、名前を押すとその人の視点になる
import type { Match, ReplayData } from "./data.ts";
import { portrait } from "./face.ts";
import type { Playback } from "./playback.ts";
import type { Purse } from "./prize.ts";
import { TEAMS } from "./scoreboard.ts";
import { $, button, clamp, el, root, time, TPS } from "./tools.ts";
import { list, number, t as inLang } from "./words.ts";

export interface Row {
  tr: HTMLElement;
  /** players の番号。録画に映っていない人は -1 */
  player: number;
  /** 時刻に沿った帯 */
  lane: HTMLElement;
}

interface Options {
  data: ReplayData;
  /** 2 チームで得点を争う試合。ほかの回では空 */
  versus: ReadonlyArray<Match>;
  purse: Purse | undefined;
  base: string;
  playback: Playback;
  /** その人の視点にする */
  select: (player: number) => void;
}

const MINUTE = 60 * TPS;

/** 表の長さ [tick]。録画と時間を合わせられない表では、録画の長さとは違う */
const lengthOf = (data: ReplayData) => (data.slot === undefined ? data.ticks : data.slot * data.slots!);

/** 時刻の文字が重なるところを省く。ゲームの始まりと終わりを優先する */
const fitTicks = (ticks: HTMLElement) => {
  const width = ticks.clientWidth;
  const shown: [number, number][] = [];
  const marks = [...ticks.children].filter((e) => e instanceof HTMLElement);
  for (const e of [...marks.filter((m) => !("minute" in m.dataset)), ...marks.filter((m) => "minute" in m.dataset)]) {
    const w = e.offsetWidth;
    if (w === 0) continue;
    // 端の文字は、はみ出さないところまで寄せる
    const x = clamp((Number.parseFloat(e.style.left) / 100) * width, Math.min(w / 2 - 8, width / 2), Math.max(width - w / 2 + 8, width / 2));
    const hit = shown.some(([a, b]) => x - w / 2 < b + 5 && x + w / 2 > a - 5);
    e.style.visibility = hit ? "hidden" : "";
    e.style.translate = `${x - (Number.parseFloat(e.style.left) / 100) * width}px`;
    if (!hit) shown.push([x - w / 2, x + w / 2]);
  }
};

/** 時刻の目盛り */
const makeTicks = (data: ReplayData, playback: Playback): HTMLElement => {
  const ticks = el("div", "rp-ticks");
  const mark = (left: string, text: string) => {
    const s = el("span", "", text);
    s.style.left = left;
    ticks.append(s);
    return s;
  };
  const markMinute = (left: string, minute: number) => {
    mark(left, inLang(`${minute}分`, `${minute} min`, `${minute} min`)).dataset.minute = "";
  };
  const T = data.ticks;
  if (data.slot !== undefined) {
    const total = lengthOf(data);
    for (let m = 0; m <= total / MINUTE; m += 3) markMinute(`${((m * MINUTE) / total) * 100}%`, m);
  } else for (const g of data.games.length ? data.games : [{ start: 0, end: T }]) {
    const minutes = (g.end - g.start) / MINUTE;
    const step = T > 40000 ? 5 : minutes > 12 ? 3 : minutes > 5 ? 2 : 1;
    if (g.start >= 0) mark(playback.percent(g.start), g.label ?? inLang("開始", "Start", "Komenco"));
    for (let m = step; m <= minutes - step / 3; m += step) if (g.start + m * MINUTE >= 0) markMinute(playback.percent(g.start + m * MINUTE), m);
    mark(playback.percent(g.end), g.end < T - 200 && !data.games.some((o) => o.start === g.end) ? inLang("終了", "End", "Fino") : "");
  }
  new ResizeObserver(() => fitTicks(ticks)).observe(ticks);
  return ticks;
};

const makeHead = ({ data, versus, purse, playback }: Options): HTMLElement => {
  const tr = el("tr");
  const axis = el("th", "rp-axis");
  axis.append(makeTicks(data, playback));
  tr.append(el("th", "rp-name", inLang("ゲーム開始から", "Since the game started", "De la komenco")), axis);
  if (hasPrize(data)) tr.append(el("th", "rp-prize", inLang("賞金", "Prize", "Premio")));
  if (purse?.ran) tr.append(el("th", "rp-prize", inLang("逃げた秒数", "Seconds as runner", "Sekundoj de fuĝo")));
  if (versus.length) tr.append(el("th", "rp-prize", inLang("得点", "Points", "Poentoj")));
  const thead = el("thead");
  thead.append(tr);
  return thead;
};
const hasPrize = (data: ReplayData) => data.rows.some((r) => r.prize !== undefined);

/** 表の 1 行のもと。記録の表に無い人 (録画しただけの人など) は、名前だけ */
type Person = Pick<ReplayData["rows"][number], "name" | "spans" | "prize" | "marks">;

/** 顔と名前 */
const makeName = (name: string, player: number, page: string | undefined, { data, base, select }: Options): HTMLElement => {
  const main = button("", () => select(player), "rp-player");
  main.append(el("span", "rp-player-name", name));
  const face = page ? el("a", "rp-portrait") : el("span", "rp-portrait");
  if (face instanceof HTMLAnchorElement) {
    face.href = page!;
    face.title = inLang(`${name} のページ`, `Page of ${name}`, `Paĝo de ${name}`);
    face.setAttribute("aria-label", face.title);
  }
  face.append(portrait(base, data.players[player]?.skin));
  // 録画した人が参加していない回 (第8回) もある
  if (data.players[player]?.local) main.append(el("small", "", data.rows.some((e) => e.name === name) ? inLang("録画", "recorder", "filmis") : inLang("録画のみ", "recorder only", "nur filmis")));
  if (player < 0) {
    main.disabled = true;
    main.title = inLang("録画に映っていません", "Not in the recording", "Ne videblas en la registraĵo");
  } else main.title = inLang(`${name} の視点にする`, `See from the view of ${name}`, `Rigardi el la vidpunkto de ${name}`);
  const box = el("div", "rp-name-row");
  box.append(face, main);
  const th = el("th", "rp-name");
  th.append(box);
  return th;
};

/** 鬼だった時間や得点を印した帯。押すとその時刻へ移る */
const makeLane = (r: Person, player: number, kinds: Record<Person["spans"][number][2], string>, { data, versus, playback }: Options): HTMLElement => {
  const lane = el("div", "rp-lane");
  const detached = data.slot !== undefined;
  const total = lengthOf(data);
  const span = (a: number, b: number, className: string, title = "") => {
    if (!detached && (b <= 0 || a >= total)) return;
    const s = el("span", className);
    s.style.left = `${(clamp(a, 0, total) / total) * 100}%`;
    s.style.width = `${((clamp(b, 0, total) - clamp(a, 0, total)) / total) * 100}%`;
    s.title = title;
    lane.append(s);
  };
  for (const g of data.games) span(g.start, g.end, "rp-game");
  /** ゲームの始まりからの時刻 */
  const from = (tick: number) => time(detached ? tick : tick - (data.games.findLast((g) => g.start <= tick)?.start ?? 0));
  for (const kind of ["exit", "touch", "oni", "green", "task", "red", "blue", "climb"] as const) {
    for (const [a, b, k] of r.spans) if (k === kind) span(a, b, `rp-span rp-${k}`, `${r.name} ${kinds[k]} ${from(a)}〜${from(b)}`);
  }
  for (const [at, text] of r.marks ?? []) {
    const s = el("span", "rp-mark", text);
    s.style.left = playback.percent(at);
    lane.append(s);
  }
  for (const { at, team } of goalsOf(versus, player)) {
    const s = el("i", `rp-goal is-${TEAMS[team].kind}`);
    s.style.left = playback.percent(at);
    s.title = inLang(`${r.name} が${TEAMS[team].name}に得点 ${from(at)}`, `${r.name} scored for the ${TEAMS[team].name} at ${from(at)}`, `${r.name} gajnis poenton por la ${TEAMS[team].name.toLowerCase()} je ${from(at)}`);
    lane.append(s);
  }
  if (!detached) {
    lane.addEventListener("click", (e) => {
      const b = lane.getBoundingClientRect();
      playback.t = ((e.clientX - b.left) / b.width) * total;
    });
  }
  return lane;
};
/** その人の得点。勝ちが決まったあとのものは数えない */
const goalsOf = (versus: ReadonlyArray<Match>, player: number) => versus.flatMap((m) => m.goals.filter((g) => g.at <= m.end && g.by.includes(player)));

/** 帯の右の、賞金・逃げた秒数・得点 */
const makeNumbers = (r: Person, player: number, { data, versus, purse }: Options): ReadonlyArray<HTMLElement> => {
  const cells: HTMLElement[] = [];
  if (hasPrize(data)) cells.push(el("td", "rp-prize", r.prize === undefined ? "" : number(r.prize)));
  if (purse?.ran) {
    // 2 ゲームある回は、合わせた秒数を出す
    const games = (purse.ran[player] ?? []).flatMap((n, i) => (n === undefined ? [] : [{ n, label: data.games[i]!.label }]));
    const cell = el("td", "rp-prize", games.length ? number(games.reduce((sum, g) => sum + g.n, 0)) : "");
    if (games.length > 1) cell.title = list(games.map((g) => `${g.label} ${number(g.n)}`));
    cells.push(cell);
  }
  if (versus.length) cells.push(el("td", "rp-prize", versus.some((m) => m.members.flat().includes(player)) ? String(goalsOf(versus, player).length) : ""));
  return cells;
};

export const makeTable = (options: Options): ReadonlyArray<Row> => {
  const { data } = options;
  /** 参加者の名前 → その人のページ */
  const pages: Readonly<Record<string, string>> = JSON.parse($("users").textContent!);
  const kinds: Record<Person["spans"][number][2], string> = JSON.parse($("kinds").textContent!);
  const others = data.players.filter((p) => !data.rows.some((r) => r.name === p.name)).map((p): Person => ({ name: p.name, spans: [] }));
  const rows = [...data.rows, ...others].map((r): Row => {
    const player = data.players.findIndex((p) => p.name === r.name);
    const tr = el("tr");
    const lane = makeLane(r, player, kinds, options);
    const axis = el("td", "rp-axis");
    axis.append(lane);
    tr.append(makeName(r.name, player, pages[r.name], options), axis, ...makeNumbers(r, player, options));
    return { tr, player, lane };
  });
  const body = el("tbody");
  body.append(...rows.map((r) => r.tr));
  $("table").replaceChildren(makeHead(options), body);

  const used: ReadonlySet<string> = new Set(data.rows.flatMap((r) => r.spans.map((s) => s[2])));
  for (const e of root.querySelectorAll<HTMLElement>("[data-legend]")) e.hidden = !used.has(e.dataset.legend!);
  $("note").textContent = data.note;
  return rows;
};
