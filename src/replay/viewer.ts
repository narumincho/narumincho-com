// 隠れ鬼の 3D リプレイの画面。録画の時刻 t (1/20 秒) を進めながら、世界・参加者・表・チャットを合わせて動かす
import * as THREE from "three";
import { Awake } from "./awake.ts";
import { changesOf } from "./changes.ts";
import { Board } from "./board.ts";
import { type Cuts, loadCuts, loadReplay, type Replay, type Score, type Shot } from "./data.ts";
import type { Film } from "./film.ts";
import { Glow } from "./glow.ts";
import { purseOf } from "./prize.ts";
import { type Look, makeLink, type Mode, readLink } from "./link.ts";
import { Drops, Items, loadImage, Player, type State } from "./player.ts";
import { makeResults, Scoreboard, scoreAt, TEAMS } from "./scoreboard.ts";
import type { Version } from "./music/list.ts";
import { Sound } from "./sound.ts";
import { scene as tagScene } from "./tags.ts";
import { serverMapUrl } from "../lib/server-map.ts";
import { caption, decimal, itemName, list, number, t as inLang } from "./words.ts";
import { World } from "./world.ts";

const TPS = 20;
const RAD = Math.PI / 180;
/** 動画のカメラの位置を表すときの、動画の大きさ */
const FILM_WIDTH = 640;
const FILM_HEIGHT = 360;

const root = document.querySelector<HTMLElement>("[data-replay]")!;
const $ = <T extends HTMLElement = HTMLElement>(name: string): T => {
  const e = root.querySelector<T>(`[data-r="${name}"]`);
  if (!e) throw new Error(`${name} がありません`);
  return e;
};
const time = (ticks: number) => {
  const s = Math.max(0, Math.floor(ticks / TPS));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};
const button = (text: string, onClick: () => void, className = "") => {
  const b = el("button", className, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
};
const look = (yaw: number, pitch: number) =>
  new THREE.Vector3(-Math.sin(yaw * RAD) * Math.cos(pitch * RAD), -Math.sin(pitch * RAD), Math.cos(yaw * RAD) * Math.cos(pitch * RAD));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const message = $("message");
const say = (text: string) => {
  message.hidden = text === "";
  message.textContent = text;
};

/** 時刻の文字が重なるところを省く。ゲームの始まりと終わりを優先する */
const fitTicks = (ticks: HTMLElement) => {
  const width = ticks.clientWidth;
  const shown: [number, number][] = [];
  const marks = [...ticks.children] as HTMLElement[];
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

async function start(replay: Replay, base: string) {
  const { data } = replay;
  const T = data.ticks;
  /** 2 チームで得点を争う試合 (第38回)。ほかの回では空 */
  const versus = data.versus ?? [];
  // テクスチャの色をそのまま出す (明るさは頂点の色に入っている)
  THREE.ColorManagement.enabled = false;
  const canvas = $<HTMLCanvasElement>("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const sky = new THREE.Color(0x9cc4de);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 90, 320);
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 700);
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const world = new World(replay);
  const items = new Items(world, base);
  scene.add(world.group);
  const players = data.players.map((_, i) => new Player(data, i, replay.tracks[i]!, items, base));
  for (const p of players) scene.add(p.root);
  const drops = new Drops(data, items);
  scene.add(drops.group);

  const game = data.games[0];
  const link = readLink(new URL(location.href));
  /** リンクで時刻が決まっているか */
  let timed = link.seconds !== undefined;
  let t = clamp(link.seconds === undefined ? (game?.start ?? 0) - 40 : link.seconds * TPS, 0, T);
  let playing = false;
  let speed = 1;
  /** 見ている人。-1 は全体 */
  let view = -1;
  /** 最後に見ていた人。はじめは録画した人 */
  let lastView = Math.max(0, data.players.findIndex((p) => p.local));
  /** fp: 1人称, tp: 3人称 (背中側から), front: 3人称 (正面から) */
  let mode: Mode = "tp";
  /** カメラをカット割り (第1回の動画か、自動カメラ) に任せているとき、その一覧 */
  let cuts: readonly Shot[] | undefined;
  /** 3人称で、ドラッグして変えた向き (その人の向きとは関係なく固定)。undefined なら背中側から見る */
  let around: { yaw: number; pitch: number } | undefined;
  let aroundDistance = 4.2;
  /** カメラを自分で (またはリンクで) 選んだか。選んでいなければ、カット割りを読み込めしだい始める */
  let picked = false;
  /** 鬼を自動で追う */
  let chasing = false;
  let fly: { x: number; y: number; z: number; yaw: number; pitch: number } | undefined;
  let flySpeed = 12;
  /** 発光表示 (壁の向こうの人も枠で見える)。使うまで用意しない */
  let glow: Glow | undefined;
  /** はじめはオン。オフにしたリンクで開いたときだけ、オフで始める */
  let glowing = link.glow;
  /** 自動カメラが、壁の向こうにいても見せる人 */
  let shining: readonly number[] = [];
  let clipY = 1e9;
  /** 曲と効果音。第1回には無い */
  let sound: Sound | undefined;

  // 全体の表示は、みんなの真ん中のあたりを上から見る
  const states = players.map((p) => p.state(Math.max(t, game?.start ?? 0)));
  const shown = states.filter((s) => s.on);
  const mean = (f: (s: State) => number) => {
    const v = (shown.length ? shown : states).map(f).sort((a, b) => a - b);
    return v[v.length >> 1] ?? 0;
  };
  // 試合では、2 つのチームのまんなかを見る
  const between = versus.length ? { x: data.size[0] / 2, y: mean((s) => s.y), z: data.size[2] / 2 } : undefined;
  const orbit = { x: mean((s) => s.x), y: mean((s) => s.y), z: mean((s) => s.z), distance: 75, yaw: 0.6, pitch: 0.9, ...between };

  // 穴の底や木の陰など、手前がふさがっていて見えないときは、見やすい向きを探す
  if (!data.underground) {
    let best = Number.POSITIVE_INFINITY;
    for (const pitch of [0.9, 1.2, 1.45]) {
      for (const yaw of [0.6, 2.2, 3.7, 5.3]) {
        let blocked = 0;
        const c = Math.cos(pitch);
        for (let d = 25; d <= orbit.distance; d++) {
          if (world.isSolid(orbit.x + d * c * Math.sin(yaw), orbit.y + d * Math.sin(pitch), orbit.z + d * c * Math.cos(yaw))) blocked++;
        }
        if (blocked < best) {
          best = blocked;
          [orbit.yaw, orbit.pitch] = [yaw, pitch];
        }
      }
    }
  }

  // ---------- 表。いちばん上の行に再生位置、下に参加者ごとの帯
  const table = $<HTMLTableElement>("table");
  const seek = $<HTMLInputElement>("seek");
  seek.max = String(T);
  $("total").textContent = time(T);
  const detached = data.slot !== undefined;
  const pct = (tick: number) => `${((clamp(tick, 0, T) / T) * 100).toFixed(3)}%`;
  const hasPrize = data.rows.some((r) => r.prize !== undefined);
  const rows: { tr: HTMLElement; player: number; lane: HTMLElement }[] = [];
  const purse = purseOf(data, replay.tracks);
  /** 参加者の名前 → その人のページ */
  const pages = JSON.parse($("users").textContent!) as Record<string, string>;

  const face = (skin?: string) => {
    const c = el("canvas", "rp-face");
    c.width = c.height = 8;
    c.setAttribute("aria-hidden", "true");
    if (skin) {
      void loadImage(`${base}skins/${skin}`).then((img) => {
        const g = c.getContext("2d")!;
        g.drawImage(img, 8, 8, 8, 8, 0, 0, 8, 8);
        g.drawImage(img, 40, 8, 8, 8, 0, 0, 8, 8);
      }, () => {});
    }
    return c;
  };
  const select = (i: number, m?: Mode) => {
    picked = true;
    if (m) mode = m;
    view = i;
    chasing = false;
    around = undefined;
    fly = undefined;
    cuts = undefined;
    refresh();
  };
  {
    const head = el("tr");
    const th = el("th", "rp-axis");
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
    if (detached) for (let m = 0; m <= (data.slot! * data.slots!) / 1200; m += 3) markMinute(`${((m * 1200) / (data.slot! * data.slots!)) * 100}%`, m);
    else for (const g of data.games.length ? data.games : [{ start: 0, end: T }]) {
      const minutes = (g.end - g.start) / 1200;
      const step = T > 40000 ? 5 : minutes > 12 ? 3 : minutes > 5 ? 2 : 1;
      if (g.start >= 0) mark(pct(g.start), g.label ?? inLang("開始", "Start", "Komenco"));
      for (let m = step; m <= minutes - step / 3; m += step) if (g.start + m * 1200 >= 0) markMinute(pct(g.start + m * 1200), m);
      mark(pct(g.end), g.end < T - 200 && !data.games.some((o) => o.start === g.end) ? inLang("終了", "End", "Fino") : "");
    }
    new ResizeObserver(() => fitTicks(ticks)).observe(ticks);
    th.append(ticks);
    head.append(el("th", "rp-name", inLang("ゲーム開始から", "Since the game started", "De la komenco")), th);
    if (hasPrize) head.append(el("th", "rp-prize", inLang("賞金", "Prize", "Premio")));
    if (purse?.ran) head.append(el("th", "rp-prize", inLang("逃げた秒数", "Seconds as runner", "Sekundoj de fuĝo")));
    if (versus.length) head.append(el("th", "rp-prize", inLang("得点", "Points", "Poentoj")));
    const thead = el("thead");
    thead.append(head);
    const body = el("tbody");
    const others = data.players.filter((p) => !data.rows.some((r) => r.name === p.name)).map((p) => ({ name: p.name, spans: [], prize: undefined, marks: undefined }));
    for (const r of [...data.rows, ...others]) {
      const player = data.players.findIndex((p) => p.name === r.name);
      const tr = el("tr");
      const name = el("th", "rp-name");
      const row = el("div", "rp-name-row");
      const main = button("", () => select(player), "rp-player");
      main.append(el("span", "rp-player-name", r.name));
      const page = pages[r.name];
      const portrait = page ? el("a", "rp-portrait") : el("span", "rp-portrait");
      if (portrait instanceof HTMLAnchorElement) {
        portrait.href = page!;
        portrait.title = inLang(`${r.name} のページ`, `Page of ${r.name}`, `Paĝo de ${r.name}`);
        portrait.setAttribute("aria-label", portrait.title);
      }
      portrait.append(face(data.players[player]?.skin));
      // 録画した人が参加していない回 (第8回) もある
      if (data.players[player]?.local) main.append(el("small", "", data.rows.some((e) => e.name === r.name) ? inLang("録画", "recorder", "filmis") : inLang("録画のみ", "recorder only", "nur filmis")));
      row.append(portrait, main);
      const lane = el("div", "rp-lane");
      const entry: (typeof rows)[number] = { tr, player, lane };
      if (player < 0) {
        main.disabled = true;
        main.title = inLang("録画に映っていません", "Not in the recording", "Ne videblas en la registraĵo");
      } else main.title = inLang(`${r.name} の視点にする`, `See from the view of ${r.name}`, `Rigardi el la vidpunkto de ${r.name}`);
      name.append(row);
      const td = el("td", "rp-axis");
      const span = (a: number, b: number, className: string, title = "") => {
        if (!detached && (b <= 0 || a >= T)) return;
        const s = el("span", className);
        const total = detached ? data.slot! * data.slots! : T;
        s.style.left = `${(clamp(a, 0, total) / total) * 100}%`;
        s.style.width = `${((clamp(b, 0, total) - clamp(a, 0, total)) / total) * 100}%`;
        s.title = title;
        lane.append(s);
      };
      for (const g of data.games) span(g.start, g.end, "rp-game");
      const kinds = JSON.parse($("kinds").textContent!) as Record<(typeof r.spans)[number][2], string>;
      const from = (tick: number) => (detached ? tick : tick - (data.games.findLast((g) => g.start <= tick)?.start ?? 0));
      for (const kind of ["exit", "touch", "oni", "green", "task", "red", "blue"] as const) {
        for (const [a, b, k] of r.spans) if (k === kind) span(a, b, `rp-span rp-${k}`, `${r.name} ${kinds[k]} ${time(from(a))}〜${time(from(b))}`);
      }
      for (const [at, text] of r.marks ?? []) {
        const s = el("span", "rp-mark", text);
        s.style.left = pct(at);
        lane.append(s);
      }
      const goals = versus.flatMap((m) => m.goals.filter((g) => g.at <= m.end && g.by.includes(player)));
      for (const { at, team } of goals) {
        const s = el("i", `rp-goal is-${TEAMS[team].kind}`);
        s.style.left = pct(at);
        s.title = inLang(`${r.name} が${TEAMS[team].name}に得点 ${time(from(at))}`, `${r.name} scored for the ${TEAMS[team].name} at ${time(from(at))}`, `${r.name} gajnis poenton por la ${TEAMS[team].name.toLowerCase()} je ${time(from(at))}`);
        lane.append(s);
      }
      if (!detached) {
        lane.addEventListener("click", (e) => {
          const b = lane.getBoundingClientRect();
          t = clamp(((e.clientX - b.left) / b.width) * T, 0, T);
        });
      }
      td.append(lane);
      tr.append(name, td);
      if (hasPrize) tr.append(el("td", "rp-prize", r.prize === undefined ? "" : number(r.prize)));
      if (purse?.ran) {
        // 2 ゲームある回は、合わせた秒数を出す
        const games = (purse.ran[player] ?? []).flatMap((n, i) => (n === undefined ? [] : [{ n, label: data.games[i]!.label }]));
        const cell = el("td", "rp-prize", games.length ? number(games.reduce((sum, g) => sum + g.n, 0)) : "");
        if (games.length > 1) cell.title = list(games.map((g) => `${g.label} ${number(g.n)}`));
        tr.append(cell);
      }
      if (versus.length) tr.append(el("td", "rp-prize", versus.some((m) => m.members.flat().includes(player)) ? String(goals.length) : ""));
      body.append(tr);
      rows.push(entry);
    }
    table.replaceChildren(thead, body);
  }
  const used = new Set(data.rows.flatMap((r) => r.spans.map((s) => s[2])));
  for (const e of root.querySelectorAll<HTMLElement>("[data-legend]")) e.hidden = !used.has(e.dataset.legend as "oni");
  $("note").textContent = data.note;

  // ---------- チャット
  const chat = $("chat");
  const lines = data.chat.map(([at, name, text]) => {
    const li = el("li");
    const b = button("", () => { t = at; });
    const words = el("span");
    words.append(el("b", "", name), text);
    b.append(el("time", "", time(at)), words);
    li.append(b);
    return li;
  });
  chat.replaceChildren(...(lines.length ? lines : [el("li", "rp-empty", inLang("チャットはありません", "There is no chat", "Ne estas babilado"))]));
  let chatShown = -1;
  const showChat = () => {
    let n = 0;
    while (n < data.chat.length && data.chat[n]![0] <= t) n++;
    if (n === chatShown) return;
    chatShown = n;
    lines.forEach((li, i) => {
      li.classList.toggle("is-later", i >= n);
      li.classList.toggle("is-now", i === n - 1);
    });
    const now = lines[Math.max(0, n - 1)];
    if (now) chat.scrollTop = Math.max(0, now.offsetTop - chat.clientHeight + now.offsetHeight + 8);
  };

  // ---------- 操作
  const play = $<HTMLButtonElement>("play");
  const awake = new Awake();
  const setPlaying = (v: boolean) => {
    playing = v;
    awake.wanted = v;
    play.textContent = v ? `❚❚ ${inLang("停止", "Pause", "Paŭzi")}` : `▶ ${inLang("再生", "Play", "Ludi")}`;
    if (v && t >= T) t = 0;
    if (sound) sound.playing = v;
    wake();
  };
  // ---------- 音。押すと鳴らす・消すが切り替わる
  const soundButton = root.querySelector<HTMLButtonElement>("[data-r=sound]");
  const volume = root.querySelector<HTMLInputElement>("[data-r=volume]");
  const version = root.querySelector<HTMLSelectElement>("[data-r=version]");
  const showSound = () => {
    if (!sound || !soundButton || !volume) return;
    const on = sound.on && sound.volume > 0;
    soundButton.textContent = on ? "🔊" : "🔇";
    soundButton.setAttribute("aria-pressed", String(on));
    volume.value = String(Math.round(sound.volume * 100));
    if (version) version.value = sound.version;
  };
  const toggleSound = () => {
    if (!sound) return;
    if (sound.volume === 0) [sound.volume, sound.on] = [0.8, true];
    else sound.on = !sound.on;
    showSound();
  };
  soundButton?.addEventListener("click", toggleSound);
  volume?.addEventListener("input", () => {
    if (!sound) return;
    [sound.volume, sound.on] = [Number(volume.value) / 100, true];
    showSound();
  });
  version?.addEventListener("change", () => {
    if (sound) sound.version = version.value as Version;
    // 選んだあともキーで操作できるようにする
    version.blur();
  });
  play.addEventListener("click", () => setPlaying(!playing));
  seek.addEventListener("input", () => { t = Number(seek.value); });
  $<HTMLSelectElement>("speed").addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    speed = Number(select.value);
    // 選んだあともキーで操作できるようにする
    select.blur();
  });
  const skip = (seconds: number) => { t = clamp(t + seconds * TPS, 0, T); };
  $("back").addEventListener("click", () => skip(-10));
  $("forward").addEventListener("click", () => skip(10));
  const jumps = $("jumps");
  const toGame = (start: number) => { t = clamp(start - 40, 0, T); };
  if (versus.length) {
    // 試合が多いので、番号だけを並べる。下の線は勝ったチームの色
    const group = el("span", "rp-group rp-match-jumps");
    group.append(el("span", "", inLang("試合", "Match", "Matĉo")), ...versus.map((m, i) => {
      const b = button(String(i + 1), () => toGame(m.start), `is-${TEAMS[m.winner].kind}`);
      b.title = inLang(
        `${i + 1} 試合目の始まりへ (赤 ${scoreAt(m, T).join(" − ")} 青)`,
        `To the start of match ${i + 1} (Red ${scoreAt(m, T).join(" − ")} Blue)`,
        `Al la komenco de la ${i + 1}-a matĉo (Ruĝa ${scoreAt(m, T).join(" − ")} Blua)`,
      );
      b.setAttribute("aria-label", inLang(`${i + 1} 試合目へ`, `To match ${i + 1}`, `Al la ${i + 1}-a matĉo`));
      return b;
    }));
    jumps.append(group);
  } else if (data.games.length > 1) for (const g of data.games) jumps.append(button(inLang(`${g.label ?? "ゲーム"}へ`, `To ${g.label ?? "game"}`, `Al: ${g.label ?? "ludo"}`), () => toGame(g.start)));
  else jumps.append(button(game && game.start > 0 ? inLang("開始へ", "To start", "Al komenco") : inLang("最初へ", "To beginning", "Al komenco"), () => toGame(game?.start ?? 0)));

  // ---------- 見せ場 (鬼がタッチしたときと、見つけたとき。試合では、得点したとき)。再生位置に印を付け、少し前へ飛べるようにする
  const LEAD = 3 * TPS;
  const changes = changesOf(data, replay.tracks);
  interface Scene {
    at: number;
    kind: "touch" | "find" | "red" | "blue";
    /** 鬼。だれがタッチしたか分からなければ -1。得点では、得点した人 */
    oni: number;
    other: number;
  }
  let scenes: Scene[] = [];
  const previousButton = $<HTMLButtonElement>("previous-scene");
  const nextButton = $<HTMLButtonElement>("next-scene");
  /** 発見は、カット割りと一緒に読み込む */
  const makeScenes = (finds: Score["finds"]) => {
    const all: Scene[] = [
      ...changes.map(({ at, by, to }): Scene => ({ at, kind: "touch", oni: by, other: to })),
      ...finds.map(([at, oni, other]): Scene => ({ at, kind: "find", oni, other })),
      ...versus.flatMap((m) => m.goals.filter((g) => g.at <= m.end).map(({ jump, team, by }): Scene => ({ at: jump, kind: TEAMS[team].kind, oni: by[0] ?? -1, other: -1 }))),
    ].sort((a, b) => a.at - b.at);
    const place = (className: string, a: number, b?: number) => {
      const e = el("i", className);
      e.style.left = pct(a);
      if (b !== undefined) e.style.width = `${((clamp(b, 0, T) - clamp(a, 0, T)) / T) * 100}%`;
      return e;
    };
    $("marks").replaceChildren(...data.games.map((g) => place("rp-game", g.start, g.end)), ...all.map((e) => place(`rp-mark-${e.kind}`, e.at)));
    for (const kind of ["touch", "find"]) root.querySelector<HTMLElement>(`[data-legend=mark-${kind}]`)!.hidden = !all.some((e) => e.kind === kind);
    // 見つけてすぐタッチしたときのように続いているものは、はじめの 1 つにまとめる
    scenes = [];
    for (const e of all) if (e.at - (scenes.at(-1)?.at ?? Number.NEGATIVE_INFINITY) > 6 * TPS) scenes.push(e);
    previousButton.hidden = nextButton.hidden = scenes.length === 0;
  };
  makeScenes([]);
  /** 少し前へ飛ぶので、その分もずらして探す */
  const nextScene = () => scenes.find((e) => e.at - LEAD > t + 5);
  const previousScene = () => scenes.findLast((e) => e.at - LEAD < t - 2 * TPS);
  const toScene = (e: Scene | undefined) => {
    if (!e) return;
    t = Math.max(0, e.at - LEAD);
    // 追っているときは、これからタッチする人から見せる
    if (chasing && e.oni >= 0 && players[e.oni]!.isOni(t) && players[e.oni]!.state(t).on) {
      view = e.oni;
      around = undefined;
      refresh();
    }
  };
  if (versus.length) {
    previousButton.title = inLang("前の得点の、少し前へ戻る", "Back to just before the previous goal", "Reen al iom antaŭ la antaŭa poento");
    nextButton.title = inLang("次の得点の、少し前へ進む", "Forward to just before the next goal", "Antaŭen al iom antaŭ la sekva poento");
  }
  previousButton.addEventListener("click", () => toScene(previousScene()));
  nextButton.addEventListener("click", () => toScene(nextScene()));

  // ---------- カメラの選択。自動カメラは、カット割りのところで決める
  const chase = $<HTMLButtonElement>("chase");
  chase.hidden = !data.players.some((p) => p.oni.length > 0);
  const startChase = () => {
    picked = true;
    fly = undefined;
    cuts = undefined;
    around = undefined;
    chasing = true;
    refresh();
  };
  chase.addEventListener("click", startChase);
  /** 見ている人が鬼でなくなったら、いちばん新しく鬼になった人へ移る */
  const followOni = () => {
    if (view >= 0 && players[view]!.isOni(t) && players[view]!.state(t).on) return;
    let best = -1;
    let since = Number.NEGATIVE_INFINITY;
    players.forEach((p, i) => {
      const span = p.info.oni.find(([a, b]) => t >= a && t < b);
      if (span && span[0] > since && p.state(t).on) [since, best] = [span[0], i];
    });
    if (best < 0 || best === view) return;
    view = best;
    around = undefined;
    refresh();
  };

  const overview = $<HTMLButtonElement>("overview");
  overview.addEventListener("click", () => select(-1));
  const free = $<HTMLButtonElement>("free");
  free.addEventListener("click", () => startFly());

  const glowButton = $<HTMLButtonElement>("glow");
  glowButton.setAttribute("aria-pressed", String(glowing));
  const toggleGlow = () => {
    glowing = !glowing;
    glowButton.setAttribute("aria-pressed", String(glowing));
  };
  glowButton.addEventListener("click", toggleGlow);

  const clip = $<HTMLInputElement>("clip");
  const updateClip = () => {
    const v = Number(clip.value);
    const top = Math.min(data.size[1], orbit.y + 40);
    clipY = v >= 100 ? 1e9 : Math.max(0, orbit.y - 16) + (v / 100) * (top - Math.max(0, orbit.y - 16));
    $("clip-value").textContent = v >= 100 ? inLang("切らない", "no cut", "sen tranĉo") : `Y ${Math.round(clipY + data.origin[1])}`;
  };
  clip.addEventListener("input", updateClip);
  // 地下の会場は、天井を切って見せる
  if (data.underground) clip.value = "40";
  updateClip();

  const held = new Set<string>();
  const stick = { forward: 0, side: 0, up: 0 };
  let sprint = false;
  let lastW = 0;
  const startFly = () => {
    if (fly) return;
    picked = true;
    const d = camera.getWorldDirection(new THREE.Vector3());
    fly = { ...camera.position, x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: Math.atan2(-d.x, d.z) / RAD, pitch: -Math.asin(clamp(d.y, -1, 1)) / RAD };
    view = -1;
    cuts = undefined;
    chasing = false;
    refresh();
  };
  const FLY = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyQ"];
  addEventListener("keyup", (e) => {
    held.delete(e.code);
    if (e.code === "KeyW") sprint = false;
  });
  addEventListener("blur", () => {
    held.clear();
    sprint = false;
  });
  addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement;
    wake();
    // 速さなどを選んだあとでも効くように、入力欄にいるかどうかは見ない。Ctrl や Shift と一緒なら、ブラウザの再読み込みに任せる
    if (e.code === "F5" && !e.ctrlKey && !e.shiftKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) cyclePerspective();
      return;
    }
    if (e.metaKey || e.altKey || target.closest("input:not([type=range]), textarea, select")) return;
    if (e.code.startsWith("Control")) return void held.add(e.code);
    if (e.ctrlKey && !fly) return;
    if (fly && (e.code === "Space" || e.code.startsWith("Shift"))) {
      held.add(e.code);
      e.preventDefault();
    } else if (FLY.includes(e.code)) {
      if (e.code === "KeyW" && !e.repeat) {
        const now = performance.now();
        sprint = now - lastW < 300;
        lastW = now;
      }
      held.add(e.code);
      startFly();
      e.preventDefault();
    } else if (e.code === "KeyK" || e.code === "KeyP" || (e.code === "Space" && !target.closest("button, a, summary"))) {
      e.preventDefault();
      // 押しっぱなしで切り替わり続けないようにする
      if (!e.repeat) setPlaying(!playing);
    } else if (e.code === "KeyJ") skip(-10);
    else if (e.code === "KeyL") skip(10);
    else if (e.code === "KeyF") {
      if (!e.repeat) toggleFull();
    } else if (e.code === "KeyG") {
      if (!e.repeat) toggleGlow();
    } else if (e.code === "KeyM") {
      if (!e.repeat) toggleSound();
    } else if (e.key === "Escape" && screen.classList.contains("is-full")) setFull(false);
    else if (target.closest("input")) return;
    else if (e.key === "ArrowRight") skip(5);
    else if (e.key === "ArrowLeft") skip(-5);
    else if (e.key === "0") select(-1);
    else if (/^[1-9]$/.test(e.key)) {
      const r = rows[Number(e.key) - 1];
      if (r && r.player >= 0) select(r.player);
    }
  });

  const stage = $("stage");
  const screen = $("screen");
  const controls = $("controls");
  if (matchMedia("(pointer: coarse)").matches) stage.classList.add("is-touch");
  {
    const pad = $("stick");
    const knob = pad.firstElementChild as HTMLElement;
    let id: number | undefined;
    const set = (e: PointerEvent) => {
      const b = pad.getBoundingClientRect();
      const r = b.width / 2;
      let [x, y] = [(e.clientX - b.left - r) / r, (e.clientY - b.top - r) / r];
      const m = Math.max(1, Math.hypot(x, y));
      [x, y] = [x / m, y / m];
      knob.style.transform = `translate(${x * r * 0.6}px, ${y * r * 0.6}px)`;
      stick.side = Math.abs(x) < 0.12 ? 0 : x;
      stick.forward = Math.abs(y) < 0.12 ? 0 : -y;
    };
    const end = () => {
      id = undefined;
      stick.forward = stick.side = 0;
      knob.style.transform = "";
    };
    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      id = e.pointerId;
      pad.setPointerCapture(id);
      startFly();
      set(e);
    });
    pad.addEventListener("pointermove", (e) => e.pointerId === id && set(e));
    pad.addEventListener("pointerup", end);
    pad.addEventListener("pointercancel", end);
    for (const [name, v] of [["up", 1], ["down", -1]] as const) {
      const b = $(name);
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        startFly();
        stick.up = v;
      });
      for (const type of ["pointerup", "pointercancel"]) b.addEventListener(type, () => { stick.up = 0; });
      b.addEventListener("contextmenu", (e) => e.preventDefault());
    }
  }
  const pointers = new Map<number, { x: number; y: number; pan: boolean; moved: number }>();
  let pinch = 0;
  const pan = (dx: number, dy: number) => {
    const s = orbit.distance * 0.0018;
    orbit.x += (-Math.cos(orbit.yaw) * dx - Math.sin(orbit.yaw) * dy) * s;
    orbit.z += (Math.sin(orbit.yaw) * dx - Math.cos(orbit.yaw) * dy) * s;
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") stage.classList.add("is-touch");
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, moved: 0 });
  });
  for (const type of ["pointerup", "pointercancel"] as const) {
    canvas.addEventListener(type, (e) => {
      pointers.delete(e.pointerId);
      pinch = 0;
    });
  }
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    if (dx === 0 && dy === 0) return;
    [p.x, p.y] = [e.clientX, e.clientY];
    p.moved += Math.hypot(dx, dy);
    if (!fly && (view >= 0 || cuts)) {
      // 押しただけのときの小さなずれでは、視点を変えない
      if (p.moved < 5) return;
      if (cuts) startFly();
      else {
        const [a, b] = [...pointers.values()];
        if (a && b) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch) aroundDistance = clamp((aroundDistance * pinch) / d, 1.5, 40);
          pinch = d;
        } else {
          // その人を追ったまま、まわりを回る。1人称からなら 3人称に変わる
          const d = camera.getWorldDirection(new THREE.Vector3());
          around ??= { yaw: Math.atan2(-d.x, d.z) / RAD, pitch: -Math.asin(clamp(d.y, -1, 1)) / RAD };
          around.yaw += dx * 0.34;
          around.pitch = clamp(around.pitch + dy * 0.34, -85, 85);
          if (mode !== "tp") {
            mode = "tp";
            refresh();
          }
        }
        return;
      }
    }
    if (fly) {
      fly.yaw += dx * 0.25;
      fly.pitch = clamp(fly.pitch + dy * 0.25, -89.9, 89.9);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      if (!a || !b) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) orbit.distance = clamp((orbit.distance * pinch) / d, 4, 300);
      pinch = d;
      pan(dx / 2, dy / 2);
    } else if (p.pan) pan(dx, dy);
    else {
      orbit.yaw -= dx * 0.006;
      orbit.pitch = clamp(orbit.pitch + dy * 0.006, -0.2, 1.55);
    }
  });
  canvas.addEventListener("wheel", (e) => {
    // 誰かの視点のときは、ページをスクロールできるようにしておく (全画面ならカメラの遠さを変える)
    const full = screen.classList.contains("is-full");
    if (!full && (view >= 0 || cuts)) return;
    e.preventDefault();
    if (view >= 0) {
      aroundDistance = clamp(aroundDistance * Math.exp(e.deltaY * 0.001), 1.5, 40);
      return;
    }
    if (fly) flySpeed = clamp(flySpeed * Math.exp(-e.deltaY * 0.001), 0.5, 80);
    else orbit.distance = clamp(orbit.distance * Math.exp(e.deltaY * 0.001), 4, 300);
  }, { passive: false });

  // ---------- 全画面。3D 表示の上に操作のバーを重ね、再生中に触らずにいたら隠す
  const fullButton = $<HTMLButtonElement>("fullscreen");
  const reel = $("reel");
  let overBar = false;
  let idle = 0;
  const wake = () => {
    screen.classList.remove("is-idle");
    clearTimeout(idle);
    if (!screen.classList.contains("is-full")) return;
    idle = window.setTimeout(() => {
      if (!playing || overBar || document.activeElement?.closest(".rp-controls select")) wake();
      else screen.classList.add("is-idle");
    }, 3000);
  };
  const enterFull = inLang("全画面", "Full screen", "Tuta ekrano");
  const leaveFull = inLang("全画面をやめる", "Leave full screen", "Forlasi la tutan ekranon");
  const setFull = (on: boolean) => {
    if (screen.classList.contains("is-full") === on) return;
    screen.classList.toggle("is-full", on);
    document.documentElement.classList.toggle("rp-lock", on);
    fullButton.textContent = on ? "✕" : "⛶";
    fullButton.title = `${on ? leaveFull : enterFull} (F)`;
    fullButton.setAttribute("aria-label", on ? leaveFull : enterFull);
    if (!on && document.fullscreenElement) void document.exitFullscreen();
    wake();
  };
  const toggleFull = () => {
    const on = !screen.classList.contains("is-full");
    setFull(on);
    // 使えない端末 (iPhone など) では、画面いっぱいに広げるだけにする
    if (on) screen.requestFullscreen?.().catch(() => {});
  };
  fullButton.addEventListener("click", toggleFull);
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) setFull(false);
  });
  for (const type of ["pointermove", "pointerdown"]) screen.addEventListener(type, wake);
  controls.addEventListener("pointerenter", (e) => { overBar = e.pointerType === "mouse"; });
  controls.addEventListener("pointerleave", () => { overBar = false; });
  new ResizeObserver(() => screen.style.setProperty("--bar", `${controls.offsetHeight}px`)).observe(controls);
  // 全画面では表が見えないので、だれを見るかをここでも選べるようにする
  const watch = $<HTMLSelectElement>("watch");
  const follow = root.querySelector<HTMLButtonElement>("[data-r=follow]");
  const perspective = $<HTMLButtonElement>("perspective");
  watch.append(new Option(inLang("だれかの視点…", "View of…", "Vidpunkto de…"), ""), ...rows.filter((r) => r.player >= 0).map((r) => new Option(data.players[r.player]!.name, String(r.player))));
  watch.options[0]!.disabled = true;
  watch.addEventListener("change", () => {
    select(Number(watch.value));
    watch.blur();
  });
  /** ゲームの F5 と同じ順に、1人称 → 背中側 → 正面 と切り替える */
  const cyclePerspective = () => {
    if (view < 0) return select(lastView, "fp");
    mode = mode === "fp" ? "tp" : mode === "tp" ? "front" : "fp";
    around = undefined;
    refresh();
  };
  perspective.addEventListener("click", () => {
    mode = mode === "fp" ? "tp" : "fp";
    around = undefined;
    refresh();
  });

  // ---------- 当日の動画 (YouTube)。リプレイと同じ時刻で流す。動画が無い時間も、止めたまま表示しておく
  let film: Film | undefined;
  const filmBox = root.querySelector<HTMLElement>("[data-r=film]");
  const loadFilm = root.querySelector<HTMLButtonElement>("[data-r=load-film]");
  const openFilm = async () => {
    if (!filmBox || !loadFilm) return;
    const fail = (error: unknown) => {
      console.error(error);
      film = undefined;
      filmBox.hidden = true;
      filmBox.replaceChildren();
      loadFilm.hidden = false;
    };
    loadFilm.hidden = true;
    filmBox.hidden = false;
    try {
      const { createFilm } = await import("./film.ts");
      film = await createFilm(filmBox, filmBox.dataset.youtube!, Number(filmBox.dataset.start), {
        get t() { return t; },
        set t(v) { t = clamp(v, 0, T); },
        get speed() { return speed; },
        set speed(v) { speed = v; $<HTMLSelectElement>("speed").value = String(v); },
        get playing() { return playing; },
        setPlaying,
      }, fail);
    } catch (error) {
      fail(error);
    }
  };
  loadFilm?.addEventListener("click", openFilm);

  // ---------- カット割り。第1回は動画のカメラに合わせ、ほかの回は scripts/auto-camera.mjs で作った自動カメラ
  const { video } = data;
  let shots: readonly Shot[] | undefined = video?.shots;
  const readCuts = async () => {
    const { shots: loaded, score }: Cuts = await loadCuts(`${base}${data.no}/`);
    shots = loaded.map((s) => (s.who === undefined ? s : { ...s, who: caption(s.who) }));
    makeScenes(score.finds);
    sound = new Sound(score, data.horns);
    showSound();
    // 読み込みのあいだに再生を始めていた
    sound.playing = playing;
  };
  const startCuts = () => {
    cuts = shots;
    chasing = false;
    fly = undefined;
    view = -1;
    // 動画の無い時間からは、動画の始まりへ移る
    if (video && !timed && (t < video.off || t >= video.off + video.len)) t = video.off;
    refresh();
  };
  follow?.addEventListener("click", async () => {
    timed = false;
    if (cuts) return;
    follow.disabled = true;
    try {
      if (!shots) await readCuts();
      startCuts();
    } catch (error) {
      console.error(error);
      follow.textContent = inLang("自動カメラ (もう一度)", "Auto camera (try again)", "Aŭtomata kamerao (reprovi)");
      follow.title = inLang("読み込めませんでした。もう一度押してください", "It could not be loaded. Please press again", "Ne eblis ŝargi. Bonvolu premi denove");
    } finally {
      follow.disabled = false;
    }
  });
  // ---------- 自動カメラのタイムライン。カットの切り替わりを拡大して流し、参加者の行には注目している時間を印す
  /** カットの帯の、1 tick の幅 (px) */
  const REEL_TICK = 1.6;
  const tableBox = table.closest<HTMLElement>(".rp-table")!;
  const reelView = $("reel-view");
  const reelStrip = reelView.firstElementChild as HTMLElement;
  /** カットごとの、帯と行の印 */
  let cutMarks: HTMLElement[][] | undefined;
  /** 顔の絵。大きさは font-size で決まる */
  const smallFace = (p: number) => {
    const skin = data.players[p]?.skin;
    const f = el("i", "rp-face");
    // 顔の上に、帽子の部分を重ねる
    if (skin) f.style.background = `url(${base}skins/${skin}) -5em -1em / 8em auto, url(${base}skins/${skin}) -1em -1em / 8em auto`;
    return f;
  };
  const board = new Board($("board"), data, purse, smallFace);
  const scoreboard = versus.length ? new Scoreboard($("versus"), $("news"), data, versus, smallFace) : undefined;
  if (versus.length) {
    $("versus").hidden = $("results").hidden = false;
    stage.classList.add("has-versus");
    $("results").replaceChildren(...makeResults(data, versus, smallFace, (m) => toGame(m.start)));
  }
  const makeReel = (reel: readonly Shot[]) => {
    reelStrip.style.width = `${T * REEL_TICK}px`;
    cutMarks = reel.map(({ a, b, who = "", cast = [] }, i) => {
      const title = `${inLang("カット", "Cut", "Sceno")} ${i + 1}  ${time(a)}〜${time(b)}  ${who}`;
      const cut = el("div", "rp-cut");
      cut.style.left = `${a * REEL_TICK}px`;
      cut.style.width = `${(b - a) * REEL_TICK}px`;
      cut.title = title;
      cut.dataset.at = String(a);
      cut.append(...cast.slice(0, 3).map(smallFace));
      cut.append(el("span", "", who));
      reelStrip.append(cut);
      if (detached) return [cut];
      return [cut, ...cast.flatMap((p, n) => {
        const lane = rows.find((r) => r.player === p)?.lane;
        if (!lane) return [];
        const s = el("span", n === 0 ? "rp-watch" : "rp-watch is-sub");
        s.style.left = pct(a);
        s.style.width = `${((b - a) / T) * 100}%`;
        s.title = title;
        lane.append(s);
        return [s];
      })];
    });
  };
  reelStrip.addEventListener("click", (e) => {
    const cut = (e.target as HTMLElement).closest<HTMLElement>("[data-at]");
    if (cut) t = Number(cut.dataset.at);
  });
  /** カットが替わったときや、自動カメラを始めたりやめたりしたときの、印の更新 */
  let marked = -1;
  const showCast = () => {
    // 動画のカメラのカットには、名前 (who) がない
    const auto = cuts?.[0]?.who !== undefined;
    if (auto && !cutMarks) makeReel(cuts!);
    reel.hidden = !auto;
    stage.classList.toggle("has-reel", auto);
    tableBox.classList.toggle("is-auto", auto);
    const now = auto ? shownCut : -1;
    if (marked !== now) {
      for (const e of cutMarks?.[marked] ?? []) e.classList.remove("is-now");
      for (const e of cutMarks?.[now] ?? []) e.classList.add("is-now");
      marked = now;
    }
    const cast = cuts?.[now]?.cast ?? [];
    for (const r of rows) r.tr.classList.toggle("is-watched", cast.includes(r.player));
  };

  const mix = (list: number[][], at: number) => {
    let k = 0;
    while (k + 1 < list.length && list[k + 1]![0]! <= at) k++;
    const a = list[k]!;
    const b = list[Math.min(list.length - 1, k + 1)]!;
    const f = b[0]! > a[0]! ? clamp((at - a[0]!) / (b[0]! - a[0]!), 0, 1) : 0;
    return (i: number) => a[i]! + (b[i]! - a[i]!) * f;
  };
  const glowOf = (p: Player) => {
    const team = p.team(t);
    return p.isOni(t) ? "red" : team === undefined ? "white" : TEAMS[team].kind;
  };
  const draw = () => {
    renderer.render(scene, camera);
    if (!glowing && shining.length === 0) return;
    glow ??= new Glow();
    glow.render(renderer, scene, camera, players.filter((p, i) => p.root.visible && (glowing || shining.includes(i))).map((p) => ({ model: p.model, color: glowOf(p) })));
  };
  /** カット割りのとおりにカメラを置いて描く */
  const renderShot = ({ panes }: Shot) => {
    const { x: w, y: h } = renderer.getSize(new THREE.Vector2());
    // 動画の 1 画素の大きさ。動画に映っている範囲がすべて入るようにする
    const k = Math.min(w / FILM_WIDTH, h / FILM_HEIGHT);
    // 座標の表示などには、はじめの画面のカメラを使うので、最後に描く
    for (const [pane, { r, lens, keys, zoom }] of [...panes.entries()].toReversed()) {
      tagScene.pane = pane;
      const [wide, cx, cy] = lens;
      const near = zoom ? clamp((t - zoom[0]) / (zoom[1] - zoom[0]), 0, 1) : 0;
      // はじめに勢いよく寄って、すっと止まる
      const fov = zoom ? wide + (zoom[2] - wide) * (1 - (1 - near) ** 3) : wide;
      const v = mix(keys, t);
      camera.position.set(v(1), v(2), v(3));
      camera.lookAt(camera.position.clone().add(look(v(4), v(5))));
      camera.fov = (2 * Math.atan((h / k / FILM_HEIGHT) * Math.tan((fov * RAD) / 2))) / RAD;
      camera.setViewOffset(w, h, -cx * k, -cy * k, w, h);
      if (r) {
        // 動画の枠の端は、画面の端まで広げる
        const left = r[0] <= 0 ? 0 : w / 2 + (r[0] - FILM_WIDTH / 2) * k;
        const right = r[1] >= FILM_WIDTH ? w : w / 2 + (r[1] - FILM_WIDTH / 2) * k;
        const top = r[2] <= 0 ? 0 : h / 2 + (r[2] - FILM_HEIGHT / 2) * k;
        const bottom = r[3] >= FILM_HEIGHT ? h : h / 2 + (r[3] - FILM_HEIGHT / 2) * k;
        renderer.setScissor(left, h - bottom, right - left, bottom - top);
      }
      renderer.setScissorTest(r !== undefined);
      draw();
    }
    renderer.setScissorTest(false);
  };

  // ---------- カメラ
  const setFov = (fov: number) => {
    if (camera.fov === fov && !camera.view?.enabled) return;
    camera.clearViewOffset();
    camera.fov = fov;
    camera.updateProjectionMatrix();
  };
  const behind = (s: State, eye: THREE.Vector3, distance: number) => {
    const step = look(s.yaw, s.pitch).multiplyScalar(-0.1);
    const p = eye.clone();
    for (let d = 0; d < distance; d += 0.1) {
      p.add(step);
      if (world.isSolid(p.x, p.y, p.z, true)) {
        p.addScaledVector(step, -2);
        break;
      }
    }
    camera.position.copy(p);
    camera.lookAt(p.distanceTo(eye) > 0.05 ? eye : eye.clone().sub(step));
  };
  const placeFly = (dt: number) => {
    if (!fly) return;
    const f = look(fly.yaw, 0);
    const forward = Number(held.has("KeyW")) - Number(held.has("KeyS")) || stick.forward;
    const side = Number(held.has("KeyD")) - Number(held.has("KeyA")) || stick.side;
    const up = Number(held.has("KeyE") || held.has("Space")) - Number(held.has("KeyQ") || held.has("ShiftLeft") || held.has("ShiftRight")) || stick.up;
    const fast = held.has("ControlLeft") || held.has("ControlRight") || (sprint && held.has("KeyW")) ? 2.5 : 1;
    const v = (flySpeed * fast * dt) / Math.max(1, Math.hypot(forward, side));
    fly.x += (f.x * forward - f.z * side) * v;
    fly.z += (f.z * forward + f.x * side) * v;
    fly.y += up * flySpeed * fast * dt;
    camera.position.set(fly.x, fly.y, fly.z);
    camera.lookAt(camera.position.clone().add(look(fly.yaw, fly.pitch)));
  };

  // ---------- 書き出し
  const exportStatus = $("export-status");
  for (const b of root.querySelectorAll<HTMLButtonElement>("[data-export]")) {
    b.addEventListener("click", async () => {
      exportStatus.textContent = inLang("書き出し中…", "Exporting…", "Eksportante…");
      await new Promise((r) => setTimeout(r, 30));
      try {
        const { exportGLB } = await import("./glb.ts");
        const radius = Number(b.dataset.export);
        const blob = await exportGLB(world, camera, data.origin, radius, inLang(`第${data.no}回 隠れ鬼 リプレイ`, `Hide-and-Tag #${data.no} replay`, `Kaŝkaptoludo #${data.no}, reludo`));
        const a = el("a");
        a.href = URL.createObjectURL(blob);
        a.download = `kakure-oni-${data.no}-${radius || "all"}.glb`;
        a.click();
        const saved = `${a.download} (${decimal(blob.size / 1048576, 1)} MB)`;
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        exportStatus.textContent = inLang(`${saved} を保存しました`, `Saved ${saved}`, `Konservita: ${saved}`);
      } catch (error) {
        exportStatus.textContent = `${inLang("書き出せませんでした", "Could not export", "Ne eblis eksporti")}: ${error instanceof Error ? error.message : error}`;
      }
    });
  }

  // ---------- 表示の更新
  const refresh = () => {
    if (view >= 0) lastView = view;
    for (const r of rows) {
      const on = view >= 0 && r.player === view;
      r.tr.classList.toggle("is-selected", on);
    }
    overview.setAttribute("aria-pressed", String(view < 0 && !fly && !cuts && !chasing));
    free.setAttribute("aria-pressed", String(fly !== undefined));
    stage.classList.toggle("is-free", fly !== undefined);
    follow?.setAttribute("aria-pressed", String(cuts !== undefined));
    chase.setAttribute("aria-pressed", String(chasing));
    watch.value = view >= 0 && !chasing ? String(view) : "";
    watch.classList.toggle("is-on", watch.value !== "");
    perspective.hidden = view < 0;
    perspective.textContent = mode === "fp" ? inLang("3人称にする", "Third person", "Tria persono") : inLang("1人称にする", "First person", "Unua persono");
    $("clip-box").hidden = view >= 0 || cuts !== undefined;
    showWho();
  };
  let shownCut = -1;
  const showWho = () => {
    showCast();
    const name = players[view]?.info.name ?? "";
    $("who").textContent = cuts ? (cuts[shownCut]?.who ?? `${inLang("動画のカメラ", "Video camera", "Filma kamerao")}${shownCut < 0 ? "" : ` ${inLang("カット", "cut", "sceno")} ${shownCut + 1}`}`) : fly ? inLang("自由カメラ", "Free camera", "Libera kamerao") : view < 0 ? inLang("全体", "Overview", "Superrigardo") : mode === "fp" ? inLang(`${name} の目線`, `View of ${name}`, `Vido de ${name}`) : name;
  };
  refresh();

  let last = performance.now();
  let shownTick = -1;
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    film?.step(dt);
    const moved = playing && !film ? dt * TPS * speed : 0;
    if (playing) {
      t += moved;
      if (t >= T) {
        t = T;
        setPlaying(false);
      }
    }
    if (chasing) followOni();
    world.sync(t);
    const cut = cuts?.findIndex((s) => t >= s.a && t < s.b) ?? -1;
    tagScene.frame++;
    if (cut !== shownCut) {
      shownCut = cut;
      tagScene.cut++;
      showWho();
    }
    const shot = cuts?.[cut];
    shining = shot?.glow ? (shot.cast ?? []) : [];
    let current: State | undefined;
    players.forEach((p, i) => {
      const s = p.state(t);
      if (i === view) current = s;
      p.root.visible = s.on && !(i === view && mode === "fp") && i !== shot?.eye;
      if (p.root.visible) p.pose(t, s, glowing || shining.includes(i) || (view < 0 && !fly && !cuts), Math.max(1, p.root.position.distanceTo(camera.position) / 16));
    });
    world.clip.constant = view >= 0 || cuts ? (shot?.clip ?? 1e9) : clipY;
    if (!shot) {
      setFov(70);
      if (fly) placeFly(dt);
      else if (current) {
        const eye = new THREE.Vector3(current.x, current.y + (current.lying ? 0.4 : current.crouch ? 1.27 : 1.62), current.z);
        if (mode === "fp") {
          camera.position.copy(eye);
          camera.lookAt(eye.clone().add(look(current.yaw, current.pitch)));
        } else {
          const from = around ?? (mode === "front" ? { yaw: current.yaw + 180, pitch: -current.pitch } : undefined);
          behind(from ? { ...current, ...from } : current, eye, aroundDistance);
          // 狭いところでカメラが近すぎるときは、頭で画面がふさがるので体を消す
          if (camera.position.distanceTo(eye) < 0.9) players[view]!.root.visible = false;
        }
      } else {
        const c = Math.cos(orbit.pitch);
        camera.position.set(orbit.x + orbit.distance * c * Math.sin(orbit.yaw), orbit.y + orbit.distance * Math.sin(orbit.pitch), orbit.z + orbit.distance * c * Math.cos(orbit.yaw));
        camera.lookAt(orbit.x, orbit.y, orbit.z);
      }
    }
    drops.sync(t, camera.position);
    sound?.step({ t, moved, cast: shot ? (shot.cast ?? []) : view >= 0 ? [view] : undefined, person: view >= 0 ? view : undefined });
    if (!reel.hidden) reelView.scrollLeft = t * REEL_TICK;
    if (shot) renderShot(shot);
    else {
      tagScene.pane = 0;
      draw();
    }

    const missing = current && !current.on;
    if (ready && missing === message.hidden) say(missing ? inLang("この時間は録画に映っていません", "Not in the recording at this time", "Ne videblas en la registraĵo je ĉi tiu tempo") : "");
    const p = camera.position;
    const [x, y, z] = [Math.floor(p.x + data.origin[0]), Math.floor(p.y + data.origin[1]), Math.floor(p.z + data.origin[2])];
    const coordinate = `X ${x}  Y ${y}  Z ${z}`;
    if ($("coordinate").textContent !== coordinate) {
      $("coordinate").textContent = coordinate;
      // 全体のときは、カメラではなく見ている先を開く
      const target = view < 0 && !fly && !cuts ? { x: Math.floor(orbit.x + data.origin[0]), z: Math.floor(orbit.z + data.origin[2]), zoom: 4 } : { x, y, z, zoom: 5 };
      $<HTMLAnchorElement>("map").href = serverMapUrl(target);
    }

    const tick = Math.floor(t);
    if (tick !== shownTick) {
      shownTick = tick;
      seek.value = String(tick);
      seek.setAttribute("aria-valuetext", time(t));
      if (!detached) table.style.setProperty("--now", pct(t));
      $("now").textContent = time(t);
      const g = data.games.findLast((e) => t >= e.start) ?? game;
      $("game").textContent = !g ? "" : t < g.start ? inLang(`開始まで ${time(g.start - t)}`, `${time(g.start - t)} to start`, `${time(g.start - t)} ĝis la komenco`)
        : t <= g.end ? `${g.label ? inLang(`${g.label} `, `${g.label}: `, `${g.label}: `) : ""}${inLang(`開始から ${time(t - g.start)}`, `${time(t - g.start)} since start`, `${time(t - g.start)} post la komenco`)}`
        : inLang("終了後", "After the game", "Post la ludo");
      const oni = players.filter((e) => e.isOni(t)).map((e) => e.info.name);
      for (const r of rows) r.tr.classList.toggle("is-oni", r.player >= 0 && players[r.player]!.isOni(t));
      $("oni").textContent = detached || !players.some((e) => e.info.oni.length) ? "" : `${inLang("いまの鬼", "Seeker now", "Nun ĉasas")}: ${list(oni) || inLang("なし", "none", "neniu")}`;
      if (versus.length) {
        const now = data.games.findLastIndex((e) => t >= e.start - 40);
        for (const list of [$("results").children, $("jumps").querySelectorAll("button")]) [...list].forEach((e, i) => e.classList.toggle("is-now", i === now));
      }
      previousButton.disabled = !previousScene();
      nextButton.disabled = !nextScene();
      showChat();
    }
    // 止めたままカメラを替えたときも、写している人に合わせる
    if (scoreboard) scoreboard.update(t);
    else board.update(t, shot ? (shot.cast ?? []) : view >= 0 ? [view] : [], (p) => players[p]!.isOni(t));
    const hat = $("hat");
    const wearing = view >= 0 && current?.on ? players[view]!.wornAt("head", t) : -1;
    const isOni = view >= 0 && players[view]!.isOni(t);
    const team = view >= 0 && current?.on ? players[view]!.team(t) : undefined;
    const hatText = isOni ? inLang("鬼", "Seeker", "Ĉasanto") : team !== undefined ? TEAMS[team].name : wearing >= 0 ? `${inLang("頭", "Head", "Kapo")}: ${itemName(data.items[wearing]!)}` : "";
    if (hat.textContent !== hatText) {
      hat.textContent = hatText;
      hat.hidden = hatText === "";
      hat.classList.toggle("is-oni", isOni);
      for (const [i, { kind }] of TEAMS.entries()) hat.classList.toggle(`is-${kind}`, i === team);
    }
    requestAnimationFrame(frame);
  };

  // ---------- いまの時刻とカメラで開くリンク
  const [ox, oy, oz] = data.origin;
  const lookNow = (): Look => {
    if (cuts) return { kind: "auto" };
    if (fly) return { kind: "free", at: [fly.x + ox, fly.y + oy, fly.z + oz, fly.yaw, fly.pitch] };
    if (chasing) return { kind: "chase" };
    if (view >= 0) return { kind: "player", name: players[view]!.info.name, mode, turn: around && [around.yaw, around.pitch, aroundDistance] };
    return { kind: "all", at: [orbit.x + ox, orbit.y + oy, orbit.z + oz, orbit.yaw / RAD, orbit.pitch / RAD, orbit.distance] };
  };
  const openLook = (l: Look) => {
    if (l.kind === "free") {
      const [x, y, z, yaw, pitch] = l.at as [number, number, number, number, number];
      fly = { x: x - ox, y: y - oy, z: z - oz, yaw, pitch: clamp(pitch, -89.9, 89.9) };
    } else if (l.kind === "all") {
      const [x, y, z, yaw, pitch, distance] = l.at as [number, number, number, number, number, number];
      Object.assign(orbit, { x: x - ox, y: y - oy, z: z - oz, yaw: yaw * RAD, pitch: clamp(pitch * RAD, -0.2, 1.55), distance: clamp(distance, 4, 300) });
    } else if (l.kind === "chase") return startChase();
    else if (l.kind === "player") {
      const i = players.findIndex((p) => p.info.name === l.name);
      if (i < 0) return;
      select(i, l.mode);
      if (l.turn) {
        around = { yaw: l.turn[0]!, pitch: clamp(l.turn[1]!, -85, 85) };
        aroundDistance = clamp(l.turn[2]!, 1.5, 40);
      }
    } else return;
    picked = true;
    refresh();
  };
  openLook(link.look);
  const share = $<HTMLButtonElement>("share");
  const shareText = share.textContent;
  let shareTimer = 0;
  share.addEventListener("click", async () => {
    const url = makeLink(location.origin + location.pathname, { seconds: t / TPS, look: lookNow(), glow: glowing });
    try {
      // スマホでは、アプリを選んで送れるようにする
      if (matchMedia("(pointer: coarse)").matches && "share" in navigator) return await navigator.share({ title: document.title, url });
      await navigator.clipboard.writeText(url);
      share.textContent = inLang("コピーしました", "Copied", "Kopiita");
      clearTimeout(shareTimer);
      shareTimer = window.setTimeout(() => { share.textContent = shareText; }, 2000);
    } catch (error) {
      // 送るのをやめただけなら、何もしない
      if (error instanceof DOMException && error.name === "AbortError") return;
      prompt(inLang("このリンクをコピーしてください", "Please copy this link", "Bonvolu kopii ĉi tiun ligilon"), url);
    }
  });

  // ---------- 読み込みながら、近いところから見せていく
  let ready = false;
  void openFilm();
  const [atlas, maps] = await Promise.all([
    loadImage(`${base}${data.no}/blocks.webp`),
    data.maps ? loadImage(`${base}${data.no}/maps.webp`) : undefined,
    follow && !shots
      ? readCuts().catch((error: unknown) => console.error(error))
      : undefined,
  ]);
  // はじめはカット割りに任せる。リンクや、読み込みのあいだに押したボタンで、ほかのカメラになっていたら変えない
  if (follow && shots && !picked) startCuts();
  world.atlas.image = atlas;
  world.atlas.needsUpdate = true;
  let mapTexture: THREE.Texture | undefined;
  if (maps) {
    mapTexture = new THREE.Texture(maps);
    mapTexture.magFilter = THREE.NearestFilter;
    mapTexture.minFilter = THREE.LinearMipmapLinearFilter;
    mapTexture.needsUpdate = true;
  }
  say(inLang("光を計算しています…", "Calculating light…", "Kalkulante la lumon…"));
  await new Promise((r) => setTimeout(r, 20));
  world.computeLight();
  world.addFrames(mapTexture);
  world.addPaintings();
  requestAnimationFrame(frame);
  await world.build(new THREE.Vector3(orbit.x, orbit.y, orbit.z), (r) => say(`${inLang("世界を組み立てています…", "Building the world…", "Konstruante la mondon…")} ${Math.round(r * 100)}%`));
  ready = true;
  say("");
  root.dataset.ready = "";
}

try {
  const base = root.dataset.base!;
  const replay = await loadReplay(`${base}${root.dataset.replay}/`, (bytes) => say(`${inLang("読み込んでいます…", "Loading…", "Ŝargante…")} ${decimal(bytes / 1048576, 1)} MB`));
  // 録画のデータにある日本語の説明とゲームの名前を、ページの言語にする
  const words = JSON.parse($("words").textContent!) as Record<string, string>;
  const { data } = replay;
  data.note = words[data.note] ?? data.note;
  for (const game of data.games) if (game.label) game.label = words[game.label] ?? game.label;
  await start(replay, base);
} catch (error) {
  console.error(error);
  say(`${inLang("リプレイを開けませんでした。", "The replay could not be opened. ", "Ne eblis malfermi la reludon. ")}${error instanceof Error ? error.message : ""}`);
}
