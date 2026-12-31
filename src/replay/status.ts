// 時刻やカメラに合わせて変わる文字の表示 (ゲームの経過時間・いまの鬼・座標・かぶっているもの)
import type { Camera } from "./camera.ts";
import type { ReplayData } from "./data.ts";
import type { Player, State } from "./player.ts";
import { TEAMS } from "./scoreboard.ts";
import type { Row } from "./table.ts";
import { $, el, time } from "./tools.ts";
import { whenOf } from "./when.ts";
import { itemName, list, t as inLang } from "./words.ts";
import { serverMapUrl } from "../lib/server-map.ts";

export class Status {
  readonly #data: ReplayData;
  readonly #players: ReadonlyArray<Player>;
  readonly #rows: ReadonlyArray<Row>;
  readonly #camera: Camera;
  readonly #coordinate = $("coordinate");
  readonly #map = $<HTMLAnchorElement>("map");
  readonly #hat = $("hat");

  constructor(data: ReplayData, players: ReadonlyArray<Player>, rows: ReadonlyArray<Row>, camera: Camera) {
    this.#data = data;
    this.#players = players;
    this.#rows = rows;
    this.#camera = camera;
  }

  /** カメラの座標と、そこをサーバーの地図で開くリンク */
  showPlace() {
    const { lens, orbit, overview } = this.#camera;
    const [ox, oy, oz] = this.#data.origin;
    const p = lens.position;
    const [x, y, z] = [Math.floor(p.x + ox), Math.floor(p.y + oy), Math.floor(p.z + oz)];
    const text = `X ${x}  Y ${y}  Z ${z}`;
    if (this.#coordinate.textContent === text) return;
    this.#coordinate.textContent = text;
    // 全体のときは、カメラではなく見ている先を開く
    const target = overview ? { x: Math.floor(orbit.x + ox), z: Math.floor(orbit.z + oz), zoom: 4 } : { x, y, z, zoom: 5 };
    this.#map.href = serverMapUrl(target);
  }

  /** 実際の日本時間 */
  showWhen(t: number) {
    const { startedAt } = this.#data;
    const root = $<HTMLTimeElement>("when");
    root.hidden = !startedAt;
    if (!startedAt) return;
    const [date, clock] = whenOf(startedAt, t);
    const iso = `${date}T${clock}+09:00`;
    if (root.dateTime === iso) return;
    root.dateTime = iso;
    root.replaceChildren(date, el("i", "", "T"), `${clock}+09`);
  }

  /** 見ている人がかぶっているもの。鬼やチームのときは、それを出す */
  showHat(t: number, current: State | undefined) {
    const player = this.#players[this.#camera.view];
    const isOni = player?.isOni(t) ?? false;
    const team = current?.on ? player?.team(t) : undefined;
    const wearing = (current?.on ? player?.wornAt("head", t) : undefined) ?? -1;
    const text = isOni ? inLang("鬼", "Seeker", "Ĉasanto") : team !== undefined ? TEAMS[team].name : wearing >= 0 ? `${inLang("頭", "Head", "Kapo")}: ${itemName(this.#data.items[wearing]!)}` : "";
    const hat = this.#hat;
    if (hat.textContent === text) return;
    hat.textContent = text;
    hat.hidden = text === "";
    hat.classList.toggle("is-oni", isOni);
    for (const [i, { kind }] of TEAMS.entries()) hat.classList.toggle(`is-${kind}`, i === team);
  }

  /** ゲームの経過時間と、いまの鬼。1 tick ごとに変わる */
  showGame(t: number) {
    const { games, slot, versus } = this.#data;
    const g = games.findLast((e) => t >= e.start) ?? games[0];
    $("game").textContent = !g ? "" : t < g.start ? inLang(`開始まで ${time(g.start - t)}`, `${time(g.start - t)} to start`, `${time(g.start - t)} ĝis la komenco`)
      : t <= g.end ? `${g.label ? inLang(`${g.label} `, `${g.label}: `, `${g.label}: `) : ""}${inLang(`開始から ${time(t - g.start)}`, `${time(t - g.start)} since start`, `${time(t - g.start)} post la komenco`)}`
      : inLang("終了後", "After the game", "Post la ludo");
    const oni = this.#players.filter((p) => p.isOni(t)).map((p) => p.info.name);
    for (const r of this.#rows) r.tr.classList.toggle("is-oni", this.#players[r.player]?.isOni(t) ?? false);
    $("oni").textContent = slot !== undefined || !this.#players.some((p) => p.info.oni.length) ? "" : `${inLang("いまの鬼", "Seeker now", "Nun ĉasas")}: ${list(oni) || inLang("なし", "none", "neniu")}`;
    if (versus?.length) {
      const now = games.findLastIndex((e) => t >= e.start - 40);
      for (const marks of [$("results").children, $("jumps").querySelectorAll("button")]) [...marks].forEach((e, i) => e.classList.toggle("is-now", i === now));
    }
  }
}
