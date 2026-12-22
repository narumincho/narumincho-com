// 隠れ鬼の 3D リプレイの画面。録画の時刻 t (1/20 秒) を進めながら、世界・参加者・表・チャットを合わせて動かす
import * as THREE from "three";
import { loadReplay, type Replay, type Shot } from "./data.ts";
import type { Film } from "./film.ts";
import { Glow } from "./glow.ts";
import { Drops, itemName, Items, loadImage, Player, type State } from "./player.ts";
import { serverMapUrl } from "../lib/server-map.ts";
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

async function start(replay: Replay, base: string) {
  const { data } = replay;
  const T = data.ticks;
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
  let t = clamp((game?.start ?? 0) - 40, 0, T);
  const hash = location.hash.match(/^#t=(\d+)$/);
  if (hash) t = clamp(Number(hash[1]) * TPS, 0, T);
  let playing = false;
  let speed = 1;
  /** 見ている人。-1 は全体 */
  let view = -1;
  /** 最後に見ていた人。はじめは録画した人 */
  let lastView = Math.max(0, data.players.findIndex((p) => p.local));
  /** fp: 1人称, tp: 3人称 (背中側から), front: 3人称 (正面から) */
  let mode: "fp" | "tp" | "front" = "tp";
  let videoCamera = false;
  /** 動画のカメラを、合わせ直す前の位置で見る */
  let beforeFix = false;
  /** 3人称で、ドラッグして変えた向き (その人の向きとは関係なく固定)。undefined なら背中側から見る */
  let around: { yaw: number; pitch: number } | undefined;
  let aroundDistance = 4.2;
  /** 鬼を自動で追う */
  let chasing = false;
  let fly: { x: number; y: number; z: number; yaw: number; pitch: number } | undefined;
  let flySpeed = 12;
  /** 発光表示 (壁の向こうの人も枠で見える)。使うまで用意しない */
  let glow: Glow | undefined;
  let glowing = false;
  let clipY = 1e9;

  // 全体の表示は、みんなの真ん中のあたりを上から見る
  const states = players.map((p) => p.state(Math.max(t, game?.start ?? 0)));
  const shown = states.filter((s) => s.on);
  const mean = (f: (s: State) => number) => {
    const v = (shown.length ? shown : states).map(f).sort((a, b) => a - b);
    return v[v.length >> 1] ?? 0;
  };
  const orbit = { x: mean((s) => s.x), y: mean((s) => s.y), z: mean((s) => s.z), distance: 75, yaw: 0.6, pitch: 0.9 };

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
  const rows: { tr: HTMLElement; player: number; fp?: HTMLButtonElement; tp?: HTMLButtonElement }[] = [];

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
  const select = (i: number, m?: "fp" | "tp") => {
    if (m) mode = m;
    view = i;
    chasing = false;
    around = undefined;
    fly = undefined;
    videoCamera = false;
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
    };
    if (detached) for (let m = 0; m <= (data.slot! * data.slots!) / 1200; m += 3) mark(`${((m * 1200) / (data.slot! * data.slots!)) * 100}%`, `${m}分`);
    else for (const g of data.games.length ? data.games : [{ start: 0, end: T }]) {
      const minutes = (g.end - g.start) / 1200;
      const step = T > 40000 ? 5 : minutes > 12 ? 3 : minutes > 5 ? 2 : 1;
      if (g.start >= 0) mark(pct(g.start), g.label ?? "開始");
      for (let m = step; m <= minutes - step / 3; m += step) if (g.start + m * 1200 >= 0) mark(pct(g.start + m * 1200), `${m}分`);
      mark(pct(g.end), g.end < T - 200 && !data.games.some((o) => o.start === g.end) ? "終了" : "");
    }
    if (!detached) th.append($("track"));
    th.append(ticks);
    head.append(el("th", "rp-name", detached ? "ゲーム開始から" : "再生位置"), th);
    if (hasPrize) head.append(el("th", "rp-prize", "賞金"));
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
      main.append(face(data.players[player]?.skin), el("span", "rp-player-name", r.name));
      // 録画した人が参加していない回 (第8回) もある
      if (data.players[player]?.local) main.append(el("small", "", data.rows.some((e) => e.name === r.name) ? "録画" : "録画のみ"));
      row.append(main);
      const entry: (typeof rows)[number] = { tr, player };
      if (player < 0) {
        main.disabled = true;
        main.title = "録画に映っていません";
      } else {
        entry.fp = button("1人称", () => select(player, "fp"), "rp-mini");
        entry.tp = button("3人称", () => select(player, "tp"), "rp-mini");
        entry.fp.setAttribute("aria-label", `${r.name} の1人称`);
        entry.tp.setAttribute("aria-label", `${r.name} の3人称`);
        row.append(entry.fp, entry.tp);
      }
      name.append(row);
      const td = el("td", "rp-axis");
      const lane = el("div", "rp-lane");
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
      const kinds = { touch: "タッチされていた", exit: "参加していない", oni: "鬼", green: "鬼 (賞金は加算)", task: "タスク" };
      const from = (tick: number) => (detached ? tick : tick - (data.games.findLast((g) => g.start <= tick)?.start ?? 0));
      for (const kind of ["exit", "touch", "oni", "green", "task"] as const) {
        for (const [a, b, k] of r.spans) if (k === kind) span(a, b, `rp-span rp-${k}`, `${r.name} ${kinds[k]} ${time(from(a))}〜${time(from(b))}`);
      }
      for (const [at, text] of r.marks ?? []) {
        const s = el("span", "rp-mark", text);
        s.style.left = pct(at);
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
      if (hasPrize) tr.append(el("td", "rp-prize", r.prize === undefined ? "" : r.prize.toLocaleString()));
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
  chat.replaceChildren(...(lines.length ? lines : [el("li", "rp-empty", "チャットはありません")]));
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
  const setPlaying = (v: boolean) => {
    playing = v;
    play.textContent = v ? "❚❚ 停止" : "▶ 再生";
    if (v && t >= T) t = 0;
    wake();
  };
  play.addEventListener("click", () => setPlaying(!playing));
  seek.addEventListener("input", () => { t = Number(seek.value); });
  $<HTMLSelectElement>("speed").addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    speed = Number(select.value);
    // 選んだあともキーで操作できるようにする
    select.blur();
  });
  const jumps = $("jumps");
  if (data.games.length > 1) for (const g of data.games) jumps.append(button(`${g.label ?? "ゲーム"}へ`, () => { t = clamp(g.start - 40, 0, T); }));
  else jumps.append(button(game && game.start > 0 ? "開始の合図へ" : "最初へ", () => { t = clamp((game?.start ?? 0) - 40, 0, T); }));

  // ---------- 鬼の交代。次の交代へ飛ぶ・いまの鬼を追う
  const LEAD = 3 * TPS;
  /** at: 鬼になった (タッチされた) 時刻, by: そのときに鬼をやめた人 */
  const changes: { at: number; by: number }[] = [];
  {
    const touched = !detached && data.rows.some((r) => r.spans.some((s) => s[2] === "touch"));
    const spans = data.players.map((p) =>
      (touched
        ? (data.rows.find((r) => r.name === p.name)?.spans ?? []).filter((s) => s[2] === "touch").map(([a, b]): [number, number] => [a, b])
        : p.oni.map(([a, b]): [number, number] => [a, b])
      ).sort((x, y) => x[0] - y[0]),
    );
    spans.forEach((list, i) => {
      let last = Number.NEGATIVE_INFINITY;
      for (const [a, b] of list) {
        // 始めから鬼だった人と、頭の印を付け直しただけのときは数えない
        if (a > TPS && data.games.some((g) => a > g.start + TPS && a < g.end) && a - last > 5 * TPS) {
          let by = -1;
          let at = a;
          let nearest = 20 * TPS;
          spans.forEach((other, j) => {
            if (j === i) return;
            for (const [, end] of other) {
              if (Math.abs(end - a) >= nearest) continue;
              nearest = Math.abs(end - a);
              by = j;
              // 頭の印は、前の鬼が外してから次の人がかぶるまでに間がある。外した時刻のほうが、タッチした瞬間に近い
              at = Math.min(a, end);
            }
          });
          changes.push({ at, by });
        }
        last = b;
      }
    });
    changes.sort((a, b) => a.at - b.at);
  }
  /** 交代の少し前へ飛ぶので、その分もずらして探す */
  const nextChange = () => changes.find((c) => c.at - LEAD > t + 5);
  const previousChange = () => changes.findLast((c) => c.at - LEAD < t - 2 * TPS);
  const toChange = (c: (typeof changes)[number] | undefined) => {
    if (!c) return;
    t = Math.max(0, c.at - LEAD);
    // 追っているときは、これからタッチする人から見せる
    if (chasing && c.by >= 0 && players[c.by]!.isOni(t) && players[c.by]!.state(t).on) {
      view = c.by;
      around = undefined;
      refresh();
    }
  };
  const previousButton = $<HTMLButtonElement>("previous-change");
  const nextButton = $<HTMLButtonElement>("next-change");
  const chase = $<HTMLButtonElement>("chase");
  previousButton.addEventListener("click", () => toChange(previousChange()));
  nextButton.addEventListener("click", () => toChange(nextChange()));
  previousButton.hidden = nextButton.hidden = changes.length === 0;
  chase.hidden = !data.players.some((p) => p.oni.length > 0);
  chase.addEventListener("click", () => {
    const on = !chasing;
    if (on) {
      fly = undefined;
      videoCamera = false;
      around = undefined;
    }
    chasing = on;
    refresh();
  });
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

  const glowButton = $<HTMLButtonElement>("glow");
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
    $("clip-value").textContent = v >= 100 ? "切らない" : `Y ${Math.round(clipY + data.origin[1])}`;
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
    const d = camera.getWorldDirection(new THREE.Vector3());
    fly = { ...camera.position, x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: Math.atan2(-d.x, d.z) / RAD, pitch: -Math.asin(clamp(d.y, -1, 1)) / RAD };
    view = -1;
    videoCamera = false;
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
    } else if (e.code === "KeyJ") t = Math.max(0, t - 10 * TPS);
    else if (e.code === "KeyL") t = Math.min(T, t + 10 * TPS);
    else if (e.code === "KeyF") {
      if (!e.repeat) toggleFull();
    } else if (e.code === "KeyG") {
      if (!e.repeat) toggleGlow();
    } else if (e.key === "Escape" && screen.classList.contains("is-full")) setFull(false);
    else if (target.closest("input")) return;
    else if (e.key === "ArrowRight") t = Math.min(T, t + 100);
    else if (e.key === "ArrowLeft") t = Math.max(0, t - 100);
    else if (e.key === "0") select(-1);
    else if (/^[1-9]$/.test(e.key)) {
      const r = rows[Number(e.key) - 1];
      if (r && r.player >= 0) select(r.player);
    }
  });

  const stage = $("stage");
  const screen = $("screen");
  const bar = $("bar");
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
    if (!fly && (view >= 0 || videoCamera)) {
      // 押しただけのときの小さなずれでは、視点を変えない
      if (p.moved < 5) return;
      if (videoCamera) startFly();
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
    if (!full && (view >= 0 || videoCamera)) return;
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
  const track = $("track");
  const trackHome = { parent: track.parentElement!, next: track.nextSibling };
  let overBar = false;
  let idle = 0;
  const wake = () => {
    screen.classList.remove("is-idle");
    clearTimeout(idle);
    if (!screen.classList.contains("is-full")) return;
    idle = window.setTimeout(() => {
      if (!playing || overBar || document.activeElement?.closest(".rp-bar select")) wake();
      else screen.classList.add("is-idle");
    }, 3000);
  };
  const setFull = (on: boolean) => {
    if (screen.classList.contains("is-full") === on) return;
    screen.classList.toggle("is-full", on);
    document.documentElement.classList.toggle("rp-lock", on);
    // シークバーは表の中にあるので、全画面のあいだだけバーに移す
    if (on) bar.prepend(track);
    else trackHome.parent.insertBefore(track, trackHome.next);
    fullButton.setAttribute("aria-label", on ? "全画面をやめる" : "全画面");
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
  bar.addEventListener("pointerenter", (e) => { overBar = e.pointerType === "mouse"; });
  bar.addEventListener("pointerleave", () => { overBar = false; });
  new ResizeObserver(() => screen.style.setProperty("--bar", `${bar.offsetHeight}px`)).observe(bar);
  // 全画面では表が見えないので、だれを見るかをバーで選ぶ
  const watch = $<HTMLSelectElement>("watch");
  const perspective = $<HTMLButtonElement>("perspective");
  watch.append(new Option("自由カメラ", "fly"), new Option("全体", "-1"), ...rows.filter((r) => r.player >= 0).map((r) => new Option(data.players[r.player]!.name, String(r.player))));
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

  // ---------- 当日の動画 (YouTube)。リプレイと同じ時刻で流す。押されるまで YouTube にはつながない
  let film: Film | undefined;
  const filmBox = root.querySelector<HTMLElement>("[data-r=film]");
  const loadFilm = root.querySelector<HTMLButtonElement>("[data-r=load-film]");
  loadFilm?.addEventListener("click", async () => {
    if (!filmBox) return;
    const fail = (error: unknown) => {
      console.error(error);
      film = undefined;
      filmBox.hidden = true;
      filmBox.replaceChildren();
      loadFilm.hidden = false;
      loadFilm.disabled = false;
      loadFilm.textContent = "動画を再生できませんでした。もう一度";
    };
    loadFilm.disabled = true;
    loadFilm.textContent = "動画を読み込んでいます…";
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
      loadFilm.hidden = true;
    } catch (error) {
      fail(error);
    }
  });
  // 第1回は、カメラも動画に合わせられる
  const { video } = data;
  const follow = root.querySelector<HTMLButtonElement>("[data-r=follow]");
  follow?.addEventListener("click", () => {
    if (!video) return;
    videoCamera = !videoCamera;
    chasing = false;
    fly = undefined;
    view = -1;
    if (videoCamera && (t < video.off || t >= video.off + video.len)) t = video.off;
    refresh();
  });
  const before = root.querySelector<HTMLButtonElement>("[data-r=before]");
  before?.addEventListener("click", () => {
    beforeFix = !beforeFix;
    refresh();
  });
  const mix = (list: number[][], at: number) => {
    let k = 0;
    while (k + 1 < list.length && list[k + 1]![0]! <= at) k++;
    const a = list[k]!;
    const b = list[Math.min(list.length - 1, k + 1)]!;
    const f = b[0]! > a[0]! ? clamp((at - a[0]!) / (b[0]! - a[0]!), 0, 1) : 0;
    return (i: number) => a[i]! + (b[i]! - a[i]!) * f;
  };
  const filmShot = (at: number): number => video?.shots.findIndex((s) => at >= s.a && at < s.b) ?? -1;
  const draw = () => {
    renderer.render(scene, camera);
    if (!glowing) return;
    glow ??= new Glow();
    glow.render(renderer, scene, camera, players.filter((p) => p.root.visible).map((p) => ({ model: p.model, oni: p.isOni(t) })));
  };
  /** 動画と同じところにカメラを置いて描く */
  const renderFilm = (shot: Shot) => {
    const panes = beforeFix || shot.use === "before" ? undefined : shot.panes;
    if (!panes) {
      placeBefore(shot);
      draw();
      return;
    }
    const { x: w, y: h } = renderer.getSize(new THREE.Vector2());
    // 動画の 1 画素の大きさ。動画に映っている範囲がすべて入るようにする
    const k = Math.min(w / FILM_WIDTH, h / FILM_HEIGHT);
    // 座標の表示などには、はじめの画面のカメラを使うので、最後に描く
    for (const { r, lens, keys } of panes.toReversed()) {
      const [fov, cx, cy] = lens;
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
  const placeBefore = (shot: Shot) => {
    const s = players[shot.s]!.state(t);
    const eye = new THREE.Vector3(s.x, s.y + 1.62, s.z);
    if (shot.pose) {
      const v = mix(shot.pose, t);
      let yaw = v(4);
      const [p0] = shot.pose;
      // 横の向きは近いほうへ回す
      for (const p of shot.pose) if (Math.abs(p[4]! - p0![4]!) > 180) yaw = p0![4]!;
      setFov(p0!.length > 6 ? v(6) : (shot.f ?? 70));
      camera.position.set(v(1), v(2), v(3));
      camera.lookAt(camera.position.clone().add(look(yaw, v(5))));
    } else if (shot.cam) {
      const v = mix(shot.cam, t);
      setFov(shot.f ?? 70);
      camera.position.set(v(1), v(2), v(3));
      camera.lookAt(camera.position.distanceTo(eye) > 2.5 ? eye : camera.position.clone().add(look(s.yaw, s.pitch)));
    } else {
      setFov(60);
      behind(s, eye, 6);
    }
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
      exportStatus.textContent = "書き出し中…";
      await new Promise((r) => setTimeout(r, 30));
      try {
        const { exportGLB } = await import("./glb.ts");
        const radius = Number(b.dataset.export);
        const blob = await exportGLB(world, camera, data.origin, radius, `第${data.no}回 隠れ鬼 リプレイ`);
        const a = el("a");
        a.href = URL.createObjectURL(blob);
        a.download = `kakure-oni-${data.no}-${radius || "all"}.glb`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        exportStatus.textContent = `${a.download} (${(blob.size / 1048576).toFixed(1)} MB) を保存しました`;
      } catch (error) {
        exportStatus.textContent = `書き出せませんでした: ${error instanceof Error ? error.message : error}`;
      }
    });
  }

  // ---------- 表示の更新
  const refresh = () => {
    if (view >= 0) lastView = view;
    for (const r of rows) {
      const on = view >= 0 && r.player === view;
      r.tr.classList.toggle("is-selected", on);
      r.fp?.setAttribute("aria-pressed", String(on && mode === "fp"));
      r.tp?.setAttribute("aria-pressed", String(on && mode !== "fp"));
    }
    overview.setAttribute("aria-pressed", String(view < 0 && !fly && !videoCamera));
    follow?.setAttribute("aria-pressed", String(videoCamera));
    chase.setAttribute("aria-pressed", String(chasing));
    watch.value = fly || videoCamera ? "fly" : String(view);
    perspective.hidden = view < 0;
    perspective.textContent = mode === "fp" ? "3人称にする" : "1人称にする";
    $("clip-box").hidden = view >= 0 || videoCamera;
    if (before) {
      before.hidden = !videoCamera;
      before.setAttribute("aria-pressed", String(beforeFix));
    }
    showWho();
  };
  let shownCut = -1;
  const showWho = () => {
    $("who").textContent = videoCamera ? `動画のカメラ${shownCut < 0 ? "" : ` カット ${shownCut + 1}`}${beforeFix ? " (変更前)" : ""}` : fly ? "自由カメラ" : view < 0 ? "全体" : `${players[view]!.info.name}${mode === "fp" ? " の目線" : ""}`;
  };
  refresh();

  let last = performance.now();
  let shownTick = -1;
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    film?.step(dt);
    if (playing) {
      if (!film) t += dt * TPS * speed;
      if (t >= T) {
        t = T;
        setPlaying(false);
      }
    }
    if (chasing) followOni();
    world.sync(t);
    let current: State | undefined;
    players.forEach((p, i) => {
      const s = p.state(t);
      if (i === view) current = s;
      p.root.visible = s.on && !(i === view && mode === "fp");
      if (p.root.visible) p.pose(t, s, glowing || (view < 0 && !fly && !videoCamera), Math.max(1, p.root.position.distanceTo(camera.position) / 16));
    });
    const cut = videoCamera ? filmShot(t) : -1;
    if (cut !== shownCut) {
      shownCut = cut;
      showWho();
    }
    const shot = video?.shots[cut];
    world.clip.constant = view >= 0 || videoCamera ? 1e9 : clipY;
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
    if (shot) renderFilm(shot);
    else draw();

    const missing = current && !current.on;
    if (ready && missing === message.hidden) say(missing ? "この時間は録画に映っていません" : "");
    const p = camera.position;
    const [x, y, z] = [Math.floor(p.x + data.origin[0]), Math.floor(p.y + data.origin[1]), Math.floor(p.z + data.origin[2])];
    const coordinate = `X ${x}  Y ${y}  Z ${z}`;
    if ($("coordinate").textContent !== coordinate) {
      $("coordinate").textContent = coordinate;
      // 全体のときは、カメラではなく見ている先を開く
      const target = view < 0 && !fly && !videoCamera ? { x: Math.floor(orbit.x + data.origin[0]), z: Math.floor(orbit.z + data.origin[2]), zoom: 4 } : { x, y, z, zoom: 5 };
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
      $("game").textContent = !g ? "" : t < g.start ? `開始まで ${time(g.start - t)}` : t <= g.end ? `${g.label ?? "開始"}${g.label ? " 開始" : ""}から ${time(t - g.start)}` : "終了後";
      const oni = players.filter((e) => e.isOni(t)).map((e) => e.info.name);
      for (const r of rows) r.tr.classList.toggle("is-oni", r.player >= 0 && players[r.player]!.isOni(t));
      $("oni").textContent = detached || !players.some((e) => e.info.oni.length) ? "" : `いまの鬼: ${oni.join("、") || "なし"}`;
      previousButton.disabled = !previousChange();
      nextButton.disabled = !nextChange();
      showChat();
    }
    const hat = $("hat");
    const wearing = view >= 0 && current?.on ? players[view]!.hatAt(t) : -1;
    const isOni = view >= 0 && players[view]!.isOni(t);
    const hatText = isOni ? "鬼" : wearing >= 0 ? `頭: ${itemName(data.items[wearing]!)}` : "";
    if (hat.textContent !== hatText) {
      hat.textContent = hatText;
      hat.hidden = hatText === "";
      hat.classList.toggle("is-oni", isOni);
    }
    requestAnimationFrame(frame);
  };

  // ---------- 読み込みながら、近いところから見せていく
  let ready = false;
  const [atlas, maps] = await Promise.all([loadImage(`${base}${data.no}/blocks.webp`), data.maps ? loadImage(`${base}${data.no}/maps.webp`) : undefined]);
  world.atlas.image = atlas;
  world.atlas.needsUpdate = true;
  let mapTexture: THREE.Texture | undefined;
  if (maps) {
    mapTexture = new THREE.Texture(maps);
    mapTexture.magFilter = THREE.NearestFilter;
    mapTexture.minFilter = THREE.LinearMipmapLinearFilter;
    mapTexture.needsUpdate = true;
  }
  say("光を計算しています…");
  await new Promise((r) => setTimeout(r, 20));
  world.computeLight();
  world.addFrames(mapTexture);
  requestAnimationFrame(frame);
  await world.build(new THREE.Vector3(orbit.x, orbit.y, orbit.z), (r) => say(`世界を組み立てています… ${Math.round(r * 100)}%`));
  ready = true;
  say("");
  root.dataset.ready = "";
}

try {
  const base = root.dataset.base!;
  const replay = await loadReplay(`${base}${root.dataset.replay}/`, (bytes) => say(`読み込んでいます… ${(bytes / 1048576).toFixed(1)} MB`));
  await start(replay, base);
} catch (error) {
  console.error(error);
  say(`リプレイを開けませんでした。${error instanceof Error ? error.message : ""}`);
}
