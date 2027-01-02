// 巨大迷宮と、場所だけを見せる 3D (src/components/Scenery.astro)。見下ろすか、中に入って歩く・飛ぶ。迷宮では、フロアごとに天井を外せる。
// 世界の描き方は、隠れ鬼の 3D リプレイ (src/replay/) と同じ
import * as THREE from "three";
import { i18n } from "../i18n/lang.ts";
import type { SkyData } from "../replay/data.ts";
import { Sky } from "../replay/sky.ts";
import { World } from "../replay/world.ts";
import { Body } from "./body.ts";
import { Caps } from "./caps.ts";
import { loadLabyrinth } from "./data.ts";
import { type Floor, floorsIn } from "./floors.ts";
import { Input } from "./input.ts";
import { makeSigns } from "./signs.ts";

type Mode = "above" | "walk" | "fly";

const RAD = Math.PI / 180;
const { clamp } = THREE.MathUtils;
/** 速さ [ブロック/秒] */
const WALK = 4.6;
/** しゃがんで歩く速さの、ふつうに歩く速さに対する割合。ゲームと同じ */
const SNEAK = 0.3;
const FLY = 9;
/** 平原の、晴れた朝。時刻は止めておく */
const MORNING: SkyData = { sky: 0x78a7ff, fog: 0xc0d8ff, time: [[0, 3500, 0]], rain: [], thunder: [] };

const root = document.querySelector<HTMLElement>("[data-labyrinth]");
if (!root) throw new Error("3D の画面がありません");
/** データのあるところ */
const base = root.dataset.labyrinth || "/labyrinth/";
const locale = i18n(location.pathname);
const { t } = locale;
const find = <T extends HTMLElement>(name: string, type: new () => T): T => {
  const element = root.querySelector(`[data-l="${name}"]`);
  if (!(element instanceof type)) throw new Error(`${name} がありません`);
  return element;
};
const canvas = find("canvas", HTMLCanvasElement);
const message = find("message", HTMLElement);
const where = find("where", HTMLElement);
/** 天井を外す高さ。迷宮にだけある */
const height = root.querySelector<HTMLInputElement>("input[data-l=height]");
const share = find("share", HTMLButtonElement);
const floorButtons: ReadonlyArray<HTMLButtonElement> = [...root.querySelectorAll<HTMLButtonElement>("button[data-floor]")];
const modeButtons: ReadonlyArray<HTMLButtonElement> = [...root.querySelectorAll<HTMLButtonElement>("button[data-mode]")];

const floors = floorButtons.length ? floorsIn(locale) : [];
const query = new URLSearchParams(location.search);

const start = async () => {
  const labyrinth = await loadLabyrinth(base, (bytes) => {
    message.textContent = `${t("読み込んでいます…", "Loading…", "Ŝargante…")} ${Math.round(bytes / 1000)} KB`;
  });
  const { data } = labyrinth;
  const [NX, NY, NZ] = data.size;
  const [OX, OY, OZ] = data.origin;
  /** はじめの全体の表示 [見ている先の x, y, z, 向き, 見下ろす角度 (度), 距離]。データに無ければ、迷宮のもの */
  const whole = data.view ?? [36 - OX, 112 - OY, 48 - OZ, 40, 24, 225];
  const distance = whole[5];

  // テクスチャの色をそのまま出す (明るさは頂点の色に入っている)
  THREE.ColorManagement.enabled = false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.localClippingEnabled = true;

  /** 変わったときだけ描く。見ているだけのときに、電池を使わないようにする */
  let dirty = true;
  const redraw = () => {
    dirty = true;
  };
  const loader = new THREE.TextureLoader();
  const sheet = loader.load("/replay/sky.png", redraw);
  sheet.magFilter = sheet.minFilter = THREE.NearestFilter;
  sheet.generateMipmaps = false;

  const scene = new THREE.Scene();
  const sky = new Sky(data.sky ?? MORNING, sheet);
  sky.sync(0);
  scene.background = sky.haze;
  scene.fog = new THREE.Fog(sky.haze, distance * 1.1, distance * 3.1);

  const world = new World(labyrinth);
  const images = new THREE.ImageLoader();
  [world.atlas.image, world.flow.image] = await Promise.all([images.loadAsync(`${base}blocks.webp`), images.loadAsync("/replay/flow.png")]);
  world.atlas.needsUpdate = world.flow.needsUpdate = true;
  world.computeLight();
  world.addFrames();
  world.addPaintings();
  const caps = new Caps(world, data);
  scene.add(sky.group, world.group, caps.mesh);
  if (data.signs.length) scene.add(makeSigns(data.signs, world.clip));

  const lens = new THREE.PerspectiveCamera(70, 1, 0.05, distance * 4);
  const body = new Body(world, data);
  const input = new Input(canvas, root);
  let mode: Mode = "above";
  /** 選んでいるフロア。undefined なら全体 */
  let floor: Floor | undefined;
  const orbit = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, distance };
  /** 歩く・飛ぶときの向き (度) */
  const gaze = { yaw: 0, pitch: 0 };

  const cut = (top: number) => {
    world.clip.constant = top - OY;
    caps.mesh.visible = top - OY < NY;
    if (caps.mesh.visible) caps.cut(top - OY);
    if (height) height.value = String(top);
    redraw();
  };
  const floorAt = (y: number): Floor | undefined => floors.findLast((f) => y >= f.base);

  /** ボタンと URL を、いまの様子に合わせる */
  const show = () => {
    const now = mode === "above" ? floor : floorAt(body.y + OY + 0.5);
    for (const b of floorButtons) b.setAttribute("aria-pressed", String(b.dataset.floor === (now?.id ?? "")));
    for (const b of modeButtons) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    where.textContent = now ? `${now.short === now.name ? "" : `${now.short} `}${now.name}` : root.dataset.name ?? "";
    root.dataset.mode = mode;
  };
  const setMode = (next: Mode) => {
    mode = next;
    if (next !== "walk") body.stand();
    if (next === "above") cut(floor?.top ?? NY + OY);
    else cut(NY + OY);
    show();
  };
  const enter = ([x, y, z, yaw, pitch = 0]: Floor["start"] | NonNullable<typeof data.start>) => {
    body.put(x - OX, y - OY, z - OZ);
    Object.assign(gaze, { yaw, pitch });
  };
  const selectFloor = (next: Floor | undefined) => {
    floor = next;
    if (mode !== "above" && next) {
      enter(next.start);
      show();
      return redraw();
    }
    if (next) {
      const [x, z, distance] = next.view;
      // 階の中はほぼ真上から、頂上は横から見る
      const look = next.id === "top" ? { y: 190, yaw: 0.7, pitch: 0.4 } : { y: next.base, yaw: 0, pitch: 1.25 };
      Object.assign(orbit, { ...look, x: x - OX, y: look.y - OY, z: z - OZ, distance });
    } else {
      const [x, y, z, yaw, pitch] = whole;
      Object.assign(orbit, { x, y, z, yaw: yaw * RAD, pitch: pitch * RAD, distance });
    }
    setMode("above");
  };

  /** 見下ろしているときに押したところ。見えている面に当たるまで、まっすぐ進む */
  const pick = (x: number, y: number): THREE.Vector3 | undefined => {
    const box = canvas.getBoundingClientRect();
    const at = lens.position.clone();
    const step = new THREE.Vector3(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2, 0.5).unproject(lens).sub(at).setLength(0.05);
    for (let d = 0; d < 400; d += 0.05) {
      at.add(step);
      if (at.y > world.clip.constant || !body.solid(at.x, at.y, at.z)) continue;
      // 壁に当たったら、その手前の床に降りる
      return at.addScaledVector(step, -0.4 / step.length());
    }
    return undefined;
  };
  const dive = (x: number, y: number) => {
    const at = pick(x, y);
    if (!at || at.y < 0) return;
    Object.assign(gaze, { yaw: 180 - orbit.yaw / RAD, pitch: 0 });
    // ブロックのまんなかに立たせて、壁にめり込まないようにする
    body.put(Math.floor(at.x) + 0.5, at.y, Math.floor(at.z) + 0.5);
    setMode("walk");
  };

  input.onDrag = (dx, dy, pan) => {
    if (mode !== "above") {
      gaze.yaw += dx * 0.25;
      gaze.pitch = clamp(gaze.pitch + dy * 0.25, -89.9, 89.9);
    } else if (pan) {
      const s = orbit.distance * 0.0018;
      orbit.x = clamp(orbit.x + (-Math.cos(orbit.yaw) * dx - Math.sin(orbit.yaw) * dy) * s, 0, NX);
      orbit.z = clamp(orbit.z + (Math.sin(orbit.yaw) * dx - Math.cos(orbit.yaw) * dy) * s, 0, NZ);
    } else {
      orbit.yaw -= dx * 0.006;
      orbit.pitch = clamp(orbit.pitch + dy * 0.006, -0.2, 1.57);
    }
    redraw();
  };
  input.onZoom = (ratio) => {
    if (mode !== "above") return;
    orbit.distance = clamp(orbit.distance * ratio, 6, distance * 1.42);
    redraw();
  };
  input.onTap = (x, y) => {
    if (mode === "above") dive(x, y);
  };
  for (const b of floorButtons) b.addEventListener("click", () => selectFloor(floors.find((f) => f.id === b.dataset.floor)));
  for (const b of modeButtons) {
    b.addEventListener("click", () => {
      const next = b.dataset.mode;
      if (next === mode) return;
      if (next === "above") {
        floor = floorAt(body.y + OY + 0.5);
        return selectFloor(floor);
      }
      if (next !== "walk" && next !== "fly") return;
      if (mode === "above") enter(floor?.start ?? data.start ?? floors.find((f) => f.id === "0")!.start);
      setMode(next);
    });
  }
  height?.addEventListener("input", () => cut(Number(height.value)));
  share.addEventListener("click", async () => {
    const url = new URL(location.pathname, location.origin);
    if (mode === "above") {
      if (floor) url.searchParams.set("floor", floor.id);
    } else url.searchParams.set("at", [body.x + OX, body.y + OY, body.z + OZ, ((gaze.yaw % 360) + 360) % 360, gaze.pitch].map((v) => Math.round(v * 10) / 10).join("_"));
    if (mode === "fly") url.searchParams.set("fly", "1");
    const label = share.textContent;
    await navigator.clipboard.writeText(url.href);
    share.textContent = t("コピーしました", "Copied", "Kopiita");
    setTimeout(() => { share.textContent = label; }, 1500);
  });
  const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.().catch(() => {}));
  const full = find("full", HTMLButtonElement);
  full.hidden = !document.fullscreenEnabled;
  full.addEventListener("click", toggleFull);

  new ResizeObserver(() => {
    const { width, height: h } = canvas.getBoundingClientRect();
    if (!width || !h) return;
    renderer.setSize(width, h, false);
    lens.aspect = width / h;
    // 縦に長い画面でも、横に見える広さを保つ
    lens.fov = lens.aspect < 1 ? Math.min(95, (2 * Math.atan(Math.tan(35 * RAD) / lens.aspect ** 0.6)) / RAD) : 70;
    lens.updateProjectionMatrix();
    redraw();
  }).observe(canvas);

  // はじめに見るところ。ヒントのページなどから、フロアや場所を指定して開ける
  const spot = query.get("at")?.split("_").map(Number);
  if (spot?.length === 5 && spot.every(Number.isFinite)) {
    enter([spot[0]!, spot[1]!, spot[2]!, spot[3]!, clamp(spot[4]!, -89.9, 89.9)]);
    setMode(query.has("fly") ? "fly" : "walk");
  } else selectFloor(floors.find((f) => f.id === query.get("floor")));

  let before = performance.now();
  let shown = "";
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - before) / 1000);
    before = now;
    if (mode !== "above") {
      const { forward, side, up, fast } = input.move;
      // 歩いているときは、上で飛び、下でしゃがむ
      if (up > 0 && mode === "walk") setMode("fly");
      if (mode === "walk") body.crouch(up < 0);
      const hurry = body.low ? 1 : fast ? 2 : 1;
      if (forward || side || (up && mode === "fly")) {
        const a = gaze.yaw * RAD;
        const v = ((mode === "walk" ? WALK * (body.low ? SNEAK : 1) : FLY) * hurry * dt) / Math.max(1, Math.hypot(forward, side));
        const [dx, dz] = [(-Math.sin(a) * forward - Math.cos(a) * side) * v, (Math.cos(a) * forward - Math.sin(a) * side) * v];
        if (mode === "walk") body.walk(dx, dz);
        else body.fly(clamp(body.x + dx, -60, NX + 60), clamp(body.y + up * FLY * hurry * dt, 0, NY + 60), clamp(body.z + dz, -60, NZ + 60));
        redraw();
      }
      if (mode === "walk" && body.sink(dt)) redraw();
      // 速く歩くときは、目も速く追いつかせて、足から離れすぎないようにする
      if (body.settle(dt, hurry)) redraw();
    }
    if (!dirty) return;
    dirty = false;
    if (mode === "above") {
      const c = Math.cos(orbit.pitch);
      lens.position.set(orbit.x + orbit.distance * c * Math.sin(orbit.yaw), orbit.y + orbit.distance * Math.sin(orbit.pitch), orbit.z + orbit.distance * c * Math.cos(orbit.yaw));
      // 真上から見ても、向きが決まるようにする
      lens.up.set(-Math.sin(orbit.yaw) * Math.sin(orbit.pitch), c, -Math.cos(orbit.yaw) * Math.sin(orbit.pitch));
      lens.lookAt(orbit.x, orbit.y, orbit.z);
    } else {
      lens.up.set(0, 1, 0);
      lens.position.set(body.x, body.eye, body.z);
      const [a, b] = [gaze.yaw * RAD, gaze.pitch * RAD];
      lens.lookAt(body.x - Math.sin(a) * Math.cos(b), body.eye - Math.sin(b), body.z + Math.cos(a) * Math.cos(b));
      const id = floorAt(body.y + OY + 0.5)?.id ?? "";
      if (id !== shown) show();
      shown = id;
    }
    // 見下ろすと、地面の下にある月が見えてしまうので、空は 1 色にする
    sky.group.visible = mode !== "above";
    sky.aim(lens);
    renderer.render(scene, lens);
  };
  requestAnimationFrame(frame);

  message.textContent = t("組み立てています…", "Building…", "Konstruante…");
  message.classList.add("is-small");
  const center = mode === "above" ? new THREE.Vector3(orbit.x, orbit.y, orbit.z) : new THREE.Vector3(body.x, body.y, body.z);
  await world.build(center, redraw);
  redraw();
  message.hidden = true;
  root.dataset.ready = "";
};

start().catch((error: unknown) => {
  console.error(error);
  message.hidden = false;
  message.classList.remove("is-small");
  message.textContent = t("3D を表示できませんでした。", "The 3D view could not be shown.", "Ne eblis montri la 3D-vidon.");
});
