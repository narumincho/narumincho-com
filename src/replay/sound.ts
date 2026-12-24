// 角笛・場面ごとの曲・発見や得点の音。どれも music/ の楽譜からブラウザの中で合成し、いつ鳴らすかは camera.bin に入っている
import { actionOf } from "./action.ts";
import type { ReplayData, Score, Tune } from "./data.ts";
import { Deck } from "./music/deck.ts";
import { type Piece, timeAt, type Version, VERSIONS } from "./music/list.ts";
import { Maker } from "./music/maker.ts";
import { readSetting, saveSetting } from "./music/setting.ts";
import type { Effect } from "./music/tunes.ts";

const TPS = 20;
/** 再生していないとき、時刻がこれだけ動かなければ、そこから再生するための音を先に作る [ミリ秒] */
const REST = 400;

interface Now {
  t: number;
  /** 前に描いたときから、再生で進んだ時間 [tick]。止まっているときは 0 */
  moved: number;
  /** カメラが写している人。だれとも決まっていなければ undefined */
  cast: readonly number[] | undefined;
  /** 1 人だけを見ているとき、その人 */
  person: number | undefined;
}

export class Sound {
  readonly #score: Score;
  /** 鳴らす角笛。0 番が「沈思」(Ponder), 1 番が「歌声」(Sing) */
  readonly #horns: [at: number, name: Effect][];
  readonly #setting = readSetting();
  readonly #maker = new Maker();
  #playing = false;
  /** 音を鳴らす台。再生を始めるまでは無い */
  #deck: Deck | undefined;
  /** いま流している曲 */
  #tune: Tune | "" = "";
  /** 曲を入れ替えた回数 */
  #turn = 0;
  /** 音を鳴らし終えた時刻と、そこから再生で進んだ時間 */
  #before = 0;
  #moved = 0;
  /** 時刻が飛んだ */
  #jumped = true;
  /** 再生していないとき、最後に時刻が動いたときと、先に音を頼んだ場面 */
  #rested = 0;
  #prepared: number | undefined;
  readonly #heard = new Map<Effect, number>();
  readonly #actions = new Map<number, [number, number][]>();

  /** blown は、録画に残っている角笛 */
  constructor(score: Score, blown: ReplayData["horns"] = []) {
    this.#score = score;
    this.#horns = score.horns.map(([at, when]) => {
      // 録画に残っていないときは、いつもの組み合わせにする
      const kind = blown.find(([t]) => Math.abs(t - at) < 2)?.[1] ?? (when === "start" ? 0 : 1);
      return [at, kind === 0 ? "ponder" : "sing"];
    });
    document.addEventListener("visibilitychange", () => this.#awake());
  }

  get on(): boolean { return this.#setting.on; }
  set on(v: boolean) {
    this.#setting.on = v;
    this.#save();
  }
  get volume(): number { return this.#setting.volume; }
  set volume(v: number) {
    this.#setting.volume = v;
    this.#save();
  }
  /** 曲の版。変えると、いまの場面の曲から入れ替わる */
  get version(): Version { return this.#setting.version; }
  set version(v: Version) {
    if (v === this.#setting.version) return;
    this.#setting.version = v;
    saveSetting(this.#setting);
    // 前の版を待っていたら、できても流さない
    this.#turn++;
    this.#tune = "";
    this.#prepared = undefined;
    if (this.#deck) this.#gather();
  }
  #piece(tune: Tune): Piece { return `${this.version}/${tune}`; }
  /** 音を出す設定になっているか */
  get #audible(): boolean { return this.on && this.volume > 0; }
  #save() {
    saveSetting(this.#setting);
    this.#awake();
  }

  /** 再生と停止に合わせる。ブラウザは、ボタンを押したときにしか音を始めさせない */
  set playing(v: boolean) {
    this.#playing = v;
    this.#awake();
  }
  #awake() {
    const wanted = this.#playing && this.#audible && !document.hidden;
    if (wanted && !this.#deck) {
      this.#deck = new Deck();
      this.#gather();
    }
    if (this.#deck) this.#deck.volume = wanted ? this.volume : 0;
  }
  /** すぐ要る音から順に、残りの音も作る。いま流す曲は、あとから頼んでも先に作る */
  #gather() {
    this.#prepare(this.#before);
    for (const [, tune] of this.#score.tunes) if (tune) void this.#maker.load(this.#piece(tune));
    for (const [, name] of this.#horns) void this.#maker.load(name);
  }

  /** この時刻から再生したときに、すぐ要る音を頼む */
  #prepare(t: number) {
    const now = Math.max(0, this.#score.tunes.findLastIndex(([at]) => t >= at));
    if (this.#prepared === now) return;
    this.#prepared = now;
    const tune = this.#score.tunes.slice(now).find(([, name]) => name)?.[1];
    if (tune) void this.#maker.load(this.#piece(tune), true);
    const horn = this.#horns.find(([at]) => at >= t)?.[1];
    if (horn) void this.#maker.load(horn);
    void this.#maker.load(this.#score.goals ? "goal" : "find");
    if (tune === "wait" || tune === "hide" || tune === "seek") void this.#maker.load(this.#piece("chase"));
  }

  /** この時刻の曲と、曲の頭にあたる時刻 */
  #scene(t: number, person: number | undefined): [Tune | "", number] {
    const now = this.#score.tunes.findLastIndex(([at]) => t >= at);
    const [since, tune] = this.#score.tunes[now] ?? [0, ""];
    // 追いかけのたびに、曲の違うところから始める
    const form = VERSIONS[this.version].tunes.chase;
    const { starts = [0] } = form;
    const enter = (at: number, n: number): [Tune, number] => ["chase", at - timeAt(form, starts[n % starts.length]!) * TPS];
    if (tune === "chase") return enter(since, this.#score.tunes.slice(0, now).filter(([, name]) => name === "chase").length);
    if (tune !== "hide" && tune !== "seek") return [tune, since];
    let action = this.#score.action;
    if (person !== undefined) {
      action = this.#actions.get(person) ?? actionOf(this.#score.chases.filter(([, , oni, other]) => oni === person || other === person).map(([a, b]) => [a, b]));
      this.#actions.set(person, action);
    }
    const chase = action.findIndex(([a, b]) => t >= a && t < b);
    return chase < 0 ? [tune, since] : enter(action[chase]![0], chase);
  }

  /** 毎回の描画で呼ぶ */
  step({ t, moved, cast, person }: Now) {
    const before = this.#before;
    this.#moved += moved;
    // シークバーなどで飛んだときは、そのあいだの効果音は鳴らさない
    if (Math.abs(t - before - this.#moved) > 1) this.#jumped = true;
    const active = this.#playing && this.#audible;
    // 再生を始めたすぐあとは、音の用意ができるまで待つ。そのあいだの角笛は、用意ができたら鳴らす
    if (active && !this.#jumped && !this.#deck?.running) return;
    [this.#before, this.#moved] = [t, 0];
    if (!this.#playing && this.#audible) {
      // 鳴らすのはボタンを押すまで待つしかないが、合成は先に始められる
      if (t !== before || !this.#rested) this.#rested = performance.now();
      else if (performance.now() - this.#rested > REST) this.#prepare(t);
    }
    if (!active || !this.#deck?.running) return;
    const jumped = this.#jumped;
    this.#jumped = false;
    if (!jumped) {
      const crossed = ([at]: readonly [number, ...unknown[]]) => at >= before && at < t;
      const horn = this.#horns.find(crossed);
      if (horn) void this.#hit(horn[1]);
      const found = this.#score.finds.some((f) => crossed(f) && (!cast || cast.includes(f[1]) || cast.includes(f[2])));
      if (found) void this.#hit("find");
      if (this.#score.goals?.some((at) => at >= before && at < t)) void this.#hit("goal");
    }
    const [tune, since] = this.#scene(t, person);
    // 同じ曲の中で飛んだときは、そのまま流し続ける。残り 1 分の曲だけは、終わりに合わせて流し直す
    if (tune === this.#tune && !(jumped && tune === "last")) return;
    this.#tune = tune;
    void this.#change(tune, (t - since) / TPS);
  }

  async #change(tune: Tune | "", at: number) {
    const deck = this.#deck!;
    const asked = deck.now;
    const turn = ++this.#turn;
    const buffer = tune ? await this.#maker.load(this.#piece(tune), true) : undefined;
    // 合成しているあいだに、次の場面へ移っていたら、そちらに任せる。場面の途中から見始めたときは、曲も途中から
    if (turn === this.#turn) deck.play(buffer, at + deck.now - asked, tune === "chase" ? "chase" : deck.position === undefined ? "alone" : "scene");
  }

  async #hit(name: Effect) {
    const deck = this.#deck!;
    const asked = deck.now;
    // 続けて見つけたときや早送りのときに、鳴りすぎないようにする
    if (asked - (this.#heard.get(name) ?? Number.NEGATIVE_INFINITY) < (name === "goal" ? 0.5 : 3)) return;
    this.#heard.set(name, asked);
    const buffer = await this.#maker.load(name, true);
    // 合成に時間がかかりすぎたら、場面とずれるので鳴らさない
    if (buffer && deck.now - asked <= 1.5) deck.hit(name, buffer);
  }
}
