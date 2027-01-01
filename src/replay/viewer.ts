// 隠れ鬼やドミノ倒しの 3D リプレイの画面。録画の時刻 t (1/20 秒) を進めながら、世界・参加者・表・チャットを合わせて動かす
import * as THREE from "three";
import { Board } from "./board.ts";
import { Camera } from "./camera.ts";
import { changesOf } from "./changes.ts";
import { type Cue, cueAt } from "./cue.ts";
import { Chat } from "./chat.ts";
import { Chooser } from "./chooser.ts";
import { Controls } from "./controls.ts";
import { type Cuts, loadCuts, loadReplay, type Match, type Replay, type ReplayData, type Shot } from "./data.ts";
import { listenExport } from "./export.ts";
import { smallFaces } from "./face.ts";
import { Falls } from "./falls.ts";
import type { Film } from "./film.ts";
import { FullScreen } from "./fullscreen.ts";
import { Highlights } from "./highlights.ts";
import { readLink } from "./link.ts";
import { Playback } from "./playback.ts";
import { Drops, Items, loadImage, Player, type State } from "./player.ts";
import { purseOf } from "./prize.ts";
import { castAt, lapsOf } from "./race.ts";
import { Reel } from "./reel.ts";
import { makeResults, Scoreboard, scoreAt, TEAMS } from "./scoreboard.ts";
import { listenShare } from "./share.ts";
import { Sound } from "./sound.ts";
import { Stage } from "./stage.ts";
import { Status } from "./status.ts";
import { makeTable } from "./table.ts";
import { scene as tagScene } from "./tags.ts";
import { $, button, el, find, message, root, say, TPS } from "./tools.ts";
import { Volume } from "./volume.ts";
import { caption, decimal, t as inLang } from "./words.ts";
import { World } from "./world.ts";

/** ゲームの始まりへ飛ぶボタン */
const makeJumps = (data: ReplayData, versus: ReadonlyArray<Match>, open: (start: number) => void) => {
  const jumps = $("jumps");
  const { games } = data;
  if (versus.length) {
    // 試合が多いので、番号だけを並べる。下の線は勝ったチームの色
    const group = el("span", "rp-group rp-match-jumps");
    group.append(el("span", "", inLang("試合", "Match", "Matĉo")), ...versus.map((m, i) => {
      const b = button(String(i + 1), () => open(m.start), `is-${TEAMS[m.winner].kind}`);
      const score = scoreAt(m, data.ticks).join(" − ");
      b.title = inLang(`${i + 1} 試合目の始まりへ (赤 ${score} 青)`, `To the start of match ${i + 1} (Red ${score} Blue)`, `Al la komenco de la ${i + 1}-a matĉo (Ruĝa ${score} Blua)`);
      b.setAttribute("aria-label", inLang(`${i + 1} 試合目へ`, `To match ${i + 1}`, `Al la ${i + 1}-a matĉo`));
      return b;
    }));
    jumps.append(group);
  } else if (games.length > 1) for (const g of games) jumps.append(button(inLang(`${g.label ?? "ゲーム"}へ`, `To ${g.label ?? "game"}`, `Al: ${g.label ?? "ludo"}`), () => open(g.start)));
  else jumps.append(button((games[0]?.start ?? 0) > 0 ? inLang("開始へ", "To start", "Al komenco") : inLang("最初へ", "To beginning", "Al komenco"), () => open(games[0]?.start ?? 0)));
};

/** 建物を切る高さのスライダー。返す関数は、全体と自由カメラで、どの高さより上を描かないか */
const listenClip = (data: ReplayData, camera: Camera) => {
  const clip = $<HTMLInputElement>("clip");
  let height = 1e9;
  const update = () => {
    const v = Number(clip.value);
    const { y } = camera.orbit;
    // 高くまで積んだ会場は、下から上までのどこでも切れるようにする
    const [bottom, top] = data.view ? [0, data.size[1]] : [Math.max(0, y - 16), Math.min(data.size[1], y + 40)];
    height = v >= 100 ? 1e9 : bottom + (v / 100) * (top - bottom);
    $("clip-value").textContent = v >= 100 ? inLang("切らない", "no cut", "sen tranĉo") : `Y ${Math.round(height + data.origin[1])}`;
  };
  clip.addEventListener("input", update);
  // 地下の会場は、天井を切って見せる
  if (data.underground) clip.value = "40";
  update();
  return () => height;
};

async function start(replay: Replay, base: string) {
  const { data } = replay;
  /** 2 チームで得点を争う試合 (第38回)。ほかの回では空 */
  const versus = data.versus ?? [];
  const link = readLink(new URL(location.href));
  /** はじめの時刻 */
  const from = link.seconds === undefined ? (data.games[0]?.start ?? 0) - 40 : link.seconds * TPS;

  // ---------- 3D の場面
  const world = new World(replay);
  const items = new Items(world, base);
  const players = data.players.map((_, i) => new Player(data, i, replay.tracks[i]!, items, base));
  const drops = new Drops(data, items);
  const falls = new Falls(data, world);
  const camera = new Camera(replay, world, players, from, () => {
    chooser.update();
    showCut();
  });
  const stage = new Stage(camera.lens, players, link.glow, data, base);
  stage.scene.add(world.group, ...players.map((p) => p.root), drops.group, falls.group);

  // ---------- 画面の部品。3D を使えないブラウザでは、ここまで来ずに終わる
  const playback = new Playback(data.ticks, from, (playing) => {
    if (volume.sound) volume.sound.playing = playing;
    full.wake();
  });
  /** 編集した動画の区間。ほかの回では空 */
  const cues = data.video?.cues ?? [];
  /** ゲームの始まりの、少し前へ飛ぶ。動画のカメラのときは、動画に映っているところまで進める */
  const toGame = (start: number) => {
    const cue = camera.cuts && cues.find((c) => c.b > start);
    playback.t = Math.max(start - 40, cue?.a ?? 0);
  };
  const purse = purseOf(data, replay.tracks);
  const face = smallFaces(base, data);
  const rows = makeTable({ data, versus, purse, base, playback, select: (player) => camera.select(player) });
  const chat = new Chat(data.chat, playback);
  const volume = new Volume();
  const full = new FullScreen(playback);
  const highlights = new Highlights(data, versus, changesOf(data, replay.tracks), playback, (who) => {
    // 頂上に着くところへ飛んだら、着く人を見せる
    if (data.arrivals) camera.select(who);
    else camera.chaseFrom(who, playback.t);
  });
  const chooser = new Chooser(camera, data, rows);
  const reel = new Reel(data, rows, playback, face);
  const status = new Status(data, players, rows, camera);
  const board = new Board($("board"), data, purse, lapsOf(data), face);
  const scoreboard = versus.length ? new Scoreboard($("versus"), $("news"), data, versus, face) : undefined;
  if (versus.length) {
    $("versus").hidden = $("results").hidden = false;
    $("stage").classList.add("has-versus");
    $("results").replaceChildren(...makeResults(data, versus, face, (m) => toGame(m.start)));
  }
  makeJumps(data, versus, toGame);
  const clipHeight = listenClip(data, camera);

  const glowButton = $<HTMLButtonElement>("glow");
  const showGlow = () => glowButton.setAttribute("aria-pressed", String(stage.glowing));
  const toggleGlow = () => {
    stage.glowing = !stage.glowing;
    showGlow();
  };
  showGlow();
  glowButton.addEventListener("click", toggleGlow);
  const controls = new Controls({
    camera, playback, full, toggleGlow,
    toggleSound: () => volume.toggle(),
    selectRow: (n) => {
      const r = rows[n];
      if (r && r.player >= 0) camera.select(r.player);
    },
  });
  listenExport(world, camera.lens, data);
  listenShare(() => ({ seconds: playback.t / TPS, look: camera.look, glow: stage.glowing }));

  // ---------- 当日の動画 (YouTube)。リプレイと同じ時刻で流す。動画が無い時間も、止めたまま表示しておく
  let film: Film | undefined;
  const filmBox = find("film");
  const loadFilm = find<HTMLButtonElement>("load-film");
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
      film = await createFilm(filmBox, filmBox.dataset.youtube!, cues.length ? cues : [{ at: 0, a: Number(filmBox.dataset.start) * TPS, b: Number.POSITIVE_INFINITY, rate: 1 }], playback, fail);
    } catch (error) {
      fail(error);
    }
  };
  loadFilm?.addEventListener("click", openFilm);

  // ---------- カット割り。第1回は動画のカメラに合わせ、ほかの回は scripts/auto-camera.ts で作った自動カメラ
  const { video } = data;
  let shots: ReadonlyArray<Shot> | undefined = video?.shots;
  /** リンクで時刻が決まっているか */
  let timed = link.seconds !== undefined;
  const readCuts = async () => {
    const { shots: loaded, score }: Cuts = await loadCuts(`${base}${data.no}/`);
    shots = loaded.map((s) => (s.who === undefined ? s : { ...s, who: caption(s.who) }));
    highlights.load(score.finds);
    const sound = new Sound(score, data.horns);
    volume.sound = sound;
    // 読み込みのあいだに再生を始めていた
    sound.playing = playback.playing;
  };
  const startCuts = () => {
    camera.startCuts(shots);
    // 動画の無い時間からは、動画の始まりへ移る
    if (video && !timed && (playback.t < video.off || playback.t >= video.off + video.len)) playback.t = video.off;
    // 早送りの区間は、動画と同じ速さで流す
    const cue = cueAt(cues, playback.t);
    if (cue) playback.speed = cue.rate;
    lastCue = cue;
  };
  let lastCue: Cue | undefined;
  /** 動画のカメラのとき、区間の終わりまで来たら、動画と同じように次の区間へ移る。速さも区間に合わせる */
  const followCue = (before: number) => {
    if (!camera.cuts || !cues.length) return;
    const ended = cues.findIndex((c) => before < c.b && playback.t >= c.b);
    const next = cues[ended + 1];
    if (ended >= 0 && next && playback.playing && playback.t - before < 5 * TPS && playback.t < next.a) playback.t = next.a;
    const cue = cueAt(cues, playback.t);
    if (!cue || cue === lastCue) return;
    if (playback.speed === (lastCue?.rate ?? 1)) playback.speed = cue.rate;
    lastCue = cue;
  };
  const { follow } = chooser;
  follow?.addEventListener("click", async () => {
    timed = false;
    if (camera.cuts) return;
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
  /** いまのカットの番号。カット割りでないときと、どのカットでもない時刻では -1 */
  let shownCut = -1;
  const showCut = () => {
    reel.update(camera.cuts, shownCut);
    chooser.showWho(shownCut);
  };

  // ---------- 毎回の描画
  /** すべて読み込んで、世界を組み立て終わった */
  let ready = false;
  let last = performance.now();
  let shownTick = -1;
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // 動画を流しているあいだは、動画が時刻を進める
    const before = playback.t;
    film?.step(dt);
    const moved = playback.playing && !film ? dt * TPS * playback.speed : 0;
    playback.advance(moved);
    followCue(before);
    const { t } = playback;
    camera.followOni(t);
    world.sync(t);

    const cut = camera.cuts?.findIndex((s) => t >= s.a && t < s.b) ?? -1;
    tagScene.frame++;
    if (cut !== shownCut) {
      shownCut = cut;
      tagScene.cut++;
      showCut();
    }
    const shot = camera.cuts?.[cut];
    const { view } = camera;
    /** 写している人。だれとも決まっていなければ undefined */
    const cast = shot ? castAt(shot, t) : view >= 0 ? [view] : undefined;
    stage.shining = shot?.glow ? (shot.cast ?? []) : [];
    let current: State | undefined;
    players.forEach((p, i) => {
      const s = p.state(t);
      if (i === view) current = s;
      p.root.visible = s.on && !(i === view && camera.mode === "fp") && i !== shot?.eye;
      if (p.root.visible) p.pose(t, s, stage.shines(i) || camera.overview, Math.max(1, p.root.position.distanceTo(camera.lens.position) / 16));
    });
    world.clip.constant = view >= 0 || camera.cuts ? (shot?.clip ?? 1e9) : clipHeight();
    if (!shot) camera.place(current, dt, controls.move);
    drops.sync(t, camera.lens.position);
    falls.sync(t);
    volume.sound?.step({ t, moved, cast, person: view >= 0 ? view : undefined });
    reel.scroll(t);
    if (shot) stage.drawShot(shot, t);
    else stage.draw(t);

    const missing = current && !current.on;
    if (ready && missing === message.hidden) say(missing ? inLang("この時間は録画に映っていません", "Not in the recording at this time", "Ne videblas en la registraĵo je ĉi tiu tempo") : "");
    status.showPlace();
    const tick = Math.floor(t);
    if (tick !== shownTick) {
      shownTick = tick;
      playback.show();
      if (data.slot === undefined) $("table").style.setProperty("--now", playback.percent(t));
      status.showGame(t);
      status.showWhen(t);
      highlights.update();
      chat.update(t);
    }
    // 止めたままカメラを替えたときも、写している人に合わせる
    if (scoreboard) scoreboard.update(t);
    else board.update(t, cast ?? [], (p) => players[p]!.isOni(t));
    status.showHat(t, current);
    requestAnimationFrame(frame);
  };

  chooser.update();
  showCut();
  camera.open(link.look);

  // ---------- 読み込みながら、近いところから見せていく
  void openFilm();
  const [atlas, flow, maps] = await Promise.all([
    loadImage(`${base}${data.no}/blocks.webp`),
    loadImage(`${base}flow.png`),
    data.maps ? loadImage(`${base}${data.no}/maps.webp`) : undefined,
    follow && !shots
      ? readCuts().catch((error: unknown) => console.error(error))
      : undefined,
  ]);
  // はじめはカット割りに任せる。リンクや、読み込みのあいだに押したボタンで、ほかのカメラになっていたら変えない
  if (follow && shots && !camera.picked) startCuts();
  world.atlas.image = atlas;
  world.flow.image = flow;
  world.atlas.needsUpdate = world.flow.needsUpdate = true;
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
  const { x, y, z } = camera.orbit;
  await world.build(new THREE.Vector3(x, y, z), (r) => say(`${inLang("世界を組み立てています…", "Building the world…", "Konstruante la mondon…")} ${Math.round(r * 100)}%`));
  ready = true;
  say("");
  root.dataset.ready = "";
}

try {
  const base = root.dataset.base!;
  const replay = await loadReplay(`${base}${root.dataset.replay}/`, (bytes) => say(`${inLang("読み込んでいます…", "Loading…", "Ŝargante…")} ${decimal(bytes / 1048576, 1)} MB`));
  // 録画のデータにある日本語の説明とゲームの名前を、ページの言語にする
  const words: Readonly<Record<string, string>> = JSON.parse($("words").textContent!);
  const { data } = replay;
  data.note = words[data.note] ?? data.note;
  for (const game of data.games) if (game.label) game.label = words[game.label] ?? game.label;
  await start(replay, base);
} catch (error) {
  console.error(error);
  say(`${inLang("リプレイを開けませんでした。", "The replay could not be opened. ", "Ne eblis malfermi la reludon. ")}${error instanceof Error ? error.message : ""}`);
}
