// 曲を聴く画面 (/kakure-oni/music/) を動かす
import { i18n } from "../../i18n/lang.ts";
import type { Tune } from "../data.ts";
import { Deck } from "./deck.ts";
import { EFFECTS, type Piece, timeAt, TUNE_ORDER, TUNES, type Version, VERSIONS } from "./list.ts";
import { Maker } from "./maker.ts";
import { readSetting, saveSetting } from "./setting.ts";
import type { Effect } from "./tunes.ts";

const { lang, t } = i18n(location.pathname);
const root = document.querySelector<HTMLElement>("[data-music]")!;
const get = <E extends HTMLElement>(name: string) => root.querySelector<E>(`[data-m="${name}"]`)!;
const [title, scene, making, parts, now, total] = ["title", "scene", "making", "parts", "now", "total"].map((name) => get(name)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
const wave = get<HTMLCanvasElement>("wave");
const pen = wave.getContext("2d")!;
const [seek, volume] = [get<HTMLInputElement>("seek"), get<HTMLInputElement>("volume")];
const [play, repeat] = [get<HTMLButtonElement>("play"), get<HTMLButtonElement>("repeat")];
const rows = [...root.querySelectorAll<HTMLButtonElement>("[data-tune]")];
const lists = [...root.querySelectorAll<HTMLElement>("[data-list]")];
const versions = [...root.querySelectorAll<HTMLButtonElement>("[data-version]")];

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
/** URL の # の後ろ → 曲。和風の版は場面の名前だけ (#hide)、ほかの版は #electronic/hide */
const read = (hash: string): [Version, Tune] | undefined => {
  const [tune, version = "japanese"] = hash.replace(/^#/, "").split("/").reverse();
  return tune && tune in TUNES && version in VERSIONS ? [version as Version, tune as Tune] : undefined;
};

const maker = new Maker();
const setting = readSetting();
/** 音を鳴らす台。ブラウザは、ボタンを押したときにしか音を始めさせないので、それまでは無い */
let deck: Deck | undefined;
let sleep = 0;
/** 音を出せるようにする。曲も効果音も鳴らさなくなったら、しばらくして止める */
const wake = () => {
  deck ??= new Deck();
  // 音量が 0 でも、台は動かしておく
  deck.volume = Math.max(1e-4, setting.volume);
  clearTimeout(sleep);
  return deck;
};
const rest = () => {
  clearTimeout(sleep);
  sleep = window.setTimeout(() => {
    if (deck && !playing) deck.volume = 0;
  }, 5000);
};
let tune: Tune = TUNE_ORDER[0]!;
let version: Version = setting.version;
const pieceOf = (name: Tune): Piece => `${version}/${name}`;
/** いまの版での、曲の形 */
const formOf = (name: Tune) => VERSIONS[version].tunes[name];
let playing = false;
let again = false;
/** 流していないときの位置 [秒]。流しているあいだは undefined で、台の時計が位置を決める */
let start: number | undefined = 0;
/** 何周目の終わりで次の曲へ進むか */
let laps = 1;
/** 終わりに向けて、曲を消し始めた */
let ending = false;
/** 曲を選び直した回数。合成を待つあいだに選び直したかを見分ける */
let turn = 0;

/** 波形の、小さな区切りごとの大きさ (0〜1) */
const shapes = new Map<Piece, Float32Array>();
const COUNT = 480;
const shapeOf = (buffer: AudioBuffer) => {
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const size = buffer.length / COUNT;
  const list = Float32Array.from({ length: COUNT }, (_, i) => {
    let sum = 0;
    let n = 0;
    for (let k = Math.floor(i * size); k < Math.floor((i + 1) * size); k += 7, n++) sum += left[k]! ** 2 + right[k]! ** 2;
    return Math.sqrt(sum / n);
  });
  const top = Math.max(...list);
  return list.map((v) => v / top);
};

const position = () => {
  const { seconds } = formOf(tune);
  return start ?? (deck?.position ?? 0) % seconds;
};

const draw = () => {
  const form = formOf(tune);
  const { seconds, parts: marks } = form;
  const at = position();
  const [w, h, ratio] = [wave.clientWidth, wave.clientHeight, devicePixelRatio];
  if (wave.width !== Math.round(w * ratio) || wave.height !== Math.round(h * ratio)) [wave.width, wave.height] = [Math.round(w * ratio), Math.round(h * ratio)];
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, w, h);
  const shape = shapes.get(pieceOf(tune));
  const step = 4;
  const n = Math.floor(w / step);
  pen.fillStyle = TUNES[tune].color;
  for (let i = 0; i < n; i++) {
    // 棒 1 本が受け持つ区切りの、いちばん大きいところ
    let v = 0;
    for (let k = Math.floor((i / n) * COUNT); k <= Math.min(COUNT - 1, Math.floor(((i + 1) / n) * COUNT)); k++) v = Math.max(v, shape?.[k] ?? 0);
    const tall = Math.max(2, v * (h - 8));
    pen.globalAlpha = i / n < at / seconds ? 1 : 0.32;
    pen.beginPath();
    pen.roundRect(i * step, (h - tall) / 2, step - 1.5, tall, 1);
    pen.fill();
  }
  pen.fillStyle = "#fff";
  pen.globalAlpha = 0.16;
  for (const [bar] of marks) if (bar > 0) pen.fillRect((timeAt(form, bar) / seconds) * w, 0, 1, h);
  pen.globalAlpha = 0.95;
  pen.fillRect(Math.min(w - 2, (at / seconds) * w), 0, 2, h);
  pen.globalAlpha = 1;

  seek.value = String(at);
  seek.setAttribute("aria-valuetext", `${clock(at)} / ${clock(seconds)}`);
  now.textContent = clock(at);
  const part = marks.findLastIndex(([bar]) => at >= timeAt(form, bar) - 0.05);
  for (const [i, button] of [...parts.children].entries()) button.setAttribute("aria-current", String(i === part));
};

const showState = () => {
  play.textContent = playing ? `⏸ ${t("停止", "Pause", "Paŭzi")}` : `▶ ${t("再生", "Play", "Ludi")}`;
  for (const list of lists) list.hidden = list.dataset.list !== version;
  for (const button of versions) button.setAttribute("aria-pressed", String(button.dataset.version === version));
  for (const row of rows) {
    const on = row.dataset.tune === pieceOf(tune);
    row.setAttribute("aria-current", String(on));
    row.classList.toggle("is-playing", on && playing);
  }
};

/** 曲を用意する。いちばん先に合成し、できたら波形を描く */
const load = async (name: Piece) => {
  if (!maker.ready(name) && name === pieceOf(tune)) [making.hidden, making.textContent] = [false, t("曲を作っています…", "Making the tune…", "La melodio estas farata…")];
  const buffer = await maker.load(name, true);
  if (buffer && !shapes.has(name)) shapes.set(name, shapeOf(buffer));
  if (name === pieceOf(tune)) {
    making.hidden = buffer !== undefined;
    if (!buffer) making.textContent = t("このブラウザでは曲を作れませんでした", "The tune could not be made in this browser", "Ne eblis fari la melodion en ĉi tiu retumilo");
    draw();
  }
  return buffer;
};

/** いまの曲を、start から流す */
const run = async () => {
  const mine = ++turn;
  const ready = wake();
  const name = pieceOf(tune);
  // 作り終わるまでのあいだ、前の曲が流れ続けないようにする
  if (!maker.ready(name)) ready.play(undefined, 0, "cut");
  const buffer = await load(name);
  if (mine !== turn || !playing || !buffer) return;
  ready.play(buffer, start ?? 0, "cut");
  start = undefined;
  laps = 1;
  ending = false;
  // 次の曲を先に作っておくと、切れ目なく続く
  if (!again) void maker.load(pieceOf(nextOf(1)));
};
const nextOf = (step: number): Tune => TUNE_ORDER.at((TUNE_ORDER.indexOf(tune) + step) % TUNE_ORDER.length)!;

const select = (name: Tune) => {
  tune = name;
  start = 0;
  const info = formOf(name);
  root.style.setProperty("--tune", TUNES[name].color);
  title.textContent = TUNES[name].title[lang];
  scene.textContent = TUNES[name].scene[lang];
  total.textContent = clock(info.seconds);
  seek.max = String(info.seconds);
  parts.replaceChildren(...info.parts.map(([bar, label], i) => {
    const [from, to] = [bar, info.parts[i + 1]?.[0] ?? info.bars].map((n) => timeAt(info, n)) as [number, number];
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label[lang];
    button.title = `${label[lang]} (${t("", "from ", "de ")}${clock(from)}${t(" から", "", "")})`;
    button.style.setProperty("--long", String(to - from));
    button.addEventListener("click", () => jump(from));
    return button;
  }));
  making.hidden = maker.ready(pieceOf(name));
  showState();
  draw();
  if (playing) void run();
  else void load(pieceOf(name));
};
const setPlaying = (v: boolean) => {
  if (!v) {
    start = position();
    deck?.play(undefined, 0, "cut");
    rest();
  }
  playing = v;
  showState();
  if (v) void run();
  draw();
};
/** 同じ曲の中で移る */
const jump = (at: number) => {
  start = at;
  if (playing) void run();
  draw();
};

/** 曲を変える。聴いている曲をそのまま共有できるように、URL に残す */
const choose = (name: Tune) => {
  select(name);
  history.replaceState(null, "", `#${version === "japanese" ? name : pieceOf(name)}`);
};

const frame = () => {
  if (playing) draw();
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
// 曲の終わりで次へ進む。画面を描かないあいだも進むように、描画とは別に見る
setInterval(() => {
  if (!deck || !playing || again || start !== undefined) return;
  const left = formOf(tune).seconds * laps - (deck.position ?? 0);
  if (left <= 0) choose(nextOf(1));
  else if (left < 2.5 && !ending) {
    ending = true;
    deck.finish(formOf(tune).seconds * laps);
  }
}, 100);

play.addEventListener("click", () => setPlaying(!playing));
get("previous").addEventListener("click", () => choose(nextOf(-1)));
get("next").addEventListener("click", () => choose(nextOf(1)));
repeat.addEventListener("click", () => {
  again = !again;
  // 何周もしたあとに切っても、いまの周の終わりまでは流す
  laps = Math.floor((start === undefined ? (deck?.position ?? 0) : 0) / formOf(tune).seconds) + 1;
  // 消え始めたあとに入れたら、流し直して続ける
  if (again && ending) jump(position());
  if (!again && playing) void maker.load(pieceOf(nextOf(1)));
  repeat.setAttribute("aria-pressed", String(again));
});
/** 終わりちょうどだと頭に戻ってしまうので、その手前までにする */
const move = (at: number) => jump(Math.max(0, Math.min(at, formOf(tune).seconds - 0.1)));
seek.addEventListener("input", () => move(Number(seek.value)));
volume.value = String(Math.round(setting.volume * 100));
volume.addEventListener("input", () => {
  setting.volume = Number(volume.value) / 100;
  saveSetting(setting);
  if (deck && playing) wake();
});
for (const row of rows) {
  row.addEventListener("click", () => {
    const name = row.dataset.tune!.split("/")[1] as Tune;
    if (name === tune) setPlaying(!playing);
    else {
      playing = true;
      choose(name);
    }
  });
}
// 版を変えたら、同じ場面の曲を頭から流す。リプレイで流れる曲も、選んだほうになる
for (const button of versions) {
  button.addEventListener("click", () => {
    setting.version = button.dataset.version as Version;
    saveSetting(setting);
    if (setting.version === version) return;
    version = setting.version;
    choose(tune);
  });
}
for (const pad of root.querySelectorAll<HTMLButtonElement>("[data-effect]")) {
  const name = pad.dataset.effect as Effect;
  let count = 0;
  pad.addEventListener("click", async () => {
    const mine = ++count;
    const ready = wake();
    pad.classList.add("is-on");
    const buffer = await maker.load(name, true);
    if (buffer) ready.hit(name, buffer);
    if (!playing) rest();
    setTimeout(() => {
      if (mine === count) pad.classList.remove("is-on");
    }, (buffer?.duration ?? 0) * 700);
  });
}
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target === volume) return;
  const step = { ArrowLeft: -5, ArrowRight: 5 }[e.key];
  if (step) {
    e.preventDefault();
    move(position() + step);
  } else if (e.key === " " && !e.repeat && !(e.target instanceof Element && e.target.closest("button, a"))) {
    // ボタンを選んでいるときは、そのボタンを押す
    e.preventDefault();
    setPlaying(!playing);
  }
});
addEventListener("hashchange", () => {
  const asked = read(location.hash);
  if (!asked || (asked[0] === version && asked[1] === tune)) return;
  version = asked[0];
  select(asked[1]);
});
new ResizeObserver(draw).observe(wave);

const asked = read(location.hash);
if (asked) version = asked[0];
select(asked?.[1] ?? TUNE_ORDER[0]!);
// 効果音は短いので、先に作っておく。押したらすぐ鳴る
for (const name of Object.keys(EFFECTS) as Effect[]) void maker.load(name);
