// カメラを選ぶボタンと、いま何を見ているかの表示
import type { Camera } from "./camera.ts";
import type { ReplayData } from "./data.ts";
import type { Row } from "./table.ts";
import { $, find } from "./tools.ts";
import { t as inLang } from "./words.ts";

export class Chooser {
  readonly #camera: Camera;
  readonly #data: ReplayData;
  readonly #rows: ReadonlyArray<Row>;
  /** カット割りのボタン。押したときのことは viewer.ts に書いてある */
  readonly follow = find<HTMLButtonElement>("follow");
  readonly #chase = $("chase");
  readonly #overview = $("overview");
  readonly #free = $("free");
  readonly #watch = $<HTMLSelectElement>("watch");
  readonly #perspective = $("perspective");

  constructor(camera: Camera, data: ReplayData, rows: ReadonlyArray<Row>) {
    this.#camera = camera;
    this.#data = data;
    this.#rows = rows;
    this.#chase.hidden = !data.players.some((p) => p.oni.length > 0);
    this.#chase.addEventListener("click", () => camera.startChase());
    this.#overview.addEventListener("click", () => camera.select(-1));
    this.#free.addEventListener("click", () => camera.startFly());
    this.#perspective.addEventListener("click", () => camera.togglePerspective());
    // 全画面では表が見えないので、だれを見るかをここでも選べるようにする
    const watch = this.#watch;
    watch.append(new Option(inLang("だれかの視点…", "View of…", "Vidpunkto de…"), ""), ...rows.filter((r) => r.player >= 0).map((r) => new Option(data.players[r.player]!.name, String(r.player))));
    watch.options[0]!.disabled = true;
    watch.addEventListener("change", () => {
      camera.select(Number(watch.value));
      watch.blur();
    });
  }

  /** 見る相手や見方が変わったときの表示 */
  update() {
    const { view, fly, cuts, chasing, mode, overview } = this.#camera;
    for (const r of this.#rows) r.tr.classList.toggle("is-selected", view >= 0 && r.player === view);
    this.#overview.setAttribute("aria-pressed", String(overview && !chasing));
    this.#free.setAttribute("aria-pressed", String(fly !== undefined));
    $("stage").classList.toggle("is-free", fly !== undefined);
    this.follow?.setAttribute("aria-pressed", String(cuts !== undefined));
    this.#chase.setAttribute("aria-pressed", String(chasing));
    this.#watch.value = view >= 0 && !chasing ? String(view) : "";
    this.#watch.classList.toggle("is-on", this.#watch.value !== "");
    this.#perspective.hidden = view < 0;
    this.#perspective.textContent = mode === "fp" ? inLang("3人称にする", "Third person", "Tria persono") : inLang("1人称にする", "First person", "Unua persono");
    $("clip-box").hidden = view >= 0 || cuts !== undefined;
  }

  /** 何を見ているかを、左上に出す。cut はいまのカットの番号 */
  showWho(cut: number) {
    $("who").textContent = this.#who(cut);
  }
  #who(cut: number): string {
    const { view, fly, cuts, mode } = this.#camera;
    if (cuts) return cuts[cut]?.who ?? `${inLang("動画のカメラ", "Video camera", "Filma kamerao")}${cut < 0 ? "" : ` ${inLang("カット", "cut", "sceno")} ${cut + 1}`}`;
    if (fly) return inLang("自由カメラ", "Free camera", "Libera kamerao");
    if (view < 0) return inLang("全体", "Overview", "Superrigardo");
    const { name } = this.#data.players[view]!;
    return mode === "fp" ? inLang(`${name} の目線`, `View of ${name}`, `Vido de ${name}`) : name;
  }
}
