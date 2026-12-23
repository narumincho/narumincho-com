// 角笛・場面ごとの曲・発見の音。どれも music/ の楽譜からブラウザの中で合成し、いつ鳴らすかは camera.bin に入っている
import { actionOf } from "./action.ts";
import type { Score, Tune } from "./data.ts";
import { RATE, type Sides } from "./music/synth.ts";
import type { Effect } from "./music/tunes.ts";

const TPS = 20;
/** 曲を入れ替えるときに重ねる長さ [秒] */
const FADE = 1.6;
/** 曲の大きさ。効果音より小さくする */
const MUSIC = 0.8;
const STORE = "replay-sound";

interface Making {
  name: Tune | Effect;
  done: (buffer: AudioBuffer | undefined) => void;
}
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
  #on = true;
  #volume = 0.8;
  #playing = false;
  #context: AudioContext | undefined;
  /** 全体の音量 */
  #master!: GainNode;
  /** 曲だけの音量。効果音が鳴るあいだは下げる */
  #music!: GainNode;
  #sleep = 0;
  /** 音を合成する人 */
  #worker: Worker | undefined;
  #making: Making | undefined;
  /** これから合成する音。先に要るものから順 */
  readonly #queue: Making[] = [];
  readonly #buffers = new Map<Tune | Effect, Promise<AudioBuffer | undefined>>();
  /** いま流している曲 */
  #tune: Tune | "" = "";
  #source: { node: AudioBufferSourceNode; gain: GainNode } | undefined;
  /** 音を鳴らし終えた時刻と、そこから再生で進んだ時間 */
  #before = 0;
  #moved = 0;
  /** 時刻が飛んだ */
  #jumped = true;
  readonly #heard = new Map<Effect, number>();
  readonly #actions = new Map<number, [number, number][]>();

  constructor(score: Score) {
    this.#score = score;
    try {
      const { on, volume } = JSON.parse(localStorage.getItem(STORE) ?? "{}") as { on?: boolean; volume?: number };
      this.#on = on ?? this.#on;
      this.#volume = volume ?? this.#volume;
    } catch {
      // 保存を使えないときは、はじめの設定のまま
    }
    document.addEventListener("visibilitychange", () => this.#awake());
  }

  get on(): boolean { return this.#on; }
  set on(v: boolean) {
    this.#on = v;
    this.#save();
  }
  get volume(): number { return this.#volume; }
  set volume(v: number) {
    this.#volume = v;
    this.#save();
  }
  #save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ on: this.#on, volume: this.#volume }));
    } catch {
      // 保存できなくても、このページでは効く
    }
    this.#awake();
  }

  /** 再生と停止に合わせる。ブラウザは、ボタンを押したときにしか音を始めさせない */
  set playing(v: boolean) {
    this.#playing = v;
    this.#awake();
  }
  #awake() {
    const wanted = this.#playing && this.#on && !document.hidden;
    if (wanted && !this.#context) {
      this.#context = new AudioContext({ sampleRate: RATE });
      this.#master = new GainNode(this.#context, { gain: 0 });
      this.#music = new GainNode(this.#context, { gain: MUSIC });
      this.#music.connect(this.#master).connect(this.#context.destination);
      // いま流す曲は、あとから頼んでも先に作る
      const tunes = this.#score.tunes.flatMap(([, tune]) => tune || []);
      for (const name of new Set<Tune | Effect>(["horn-start", "find", ...tunes.slice(0, 1), "chase", ...tunes, "horn-end"])) void this.#load(name);
    }
    const context = this.#context;
    if (!context) return;
    clearTimeout(this.#sleep);
    if (wanted) void context.resume();
    // ぷつっと切れないように、小さくしてから止める
    else this.#sleep = window.setTimeout(() => void context.suspend(), 250);
    // 耳には、2 乗したほうがつまみの動きに合って聞こえる
    this.#master.gain.setTargetAtTime(wanted ? this.#volume ** 2 : 0, context.currentTime, 0.05);
  }

  /** 音を用意する。まだ作っていなければ順番待ちに入れ、first なら、いちばん先に作る */
  #load(name: Tune | Effect, first = false): Promise<AudioBuffer | undefined> {
    let buffer = this.#buffers.get(name);
    if (!buffer) {
      buffer = new Promise((done) => this.#queue.push({ name, done }));
      this.#buffers.set(name, buffer);
    }
    if (first) this.#queue.sort((a, b) => Number(b.name === name) - Number(a.name === name));
    this.#make();
    return buffer;
  }
  /** 順番の来た音を 1 つ合成する */
  #make() {
    if (this.#making) return;
    this.#making = this.#queue.shift();
    if (!this.#making) {
      this.#worker?.terminate();
      this.#worker = undefined;
      return;
    }
    if (!this.#worker) {
      this.#worker = new Worker(new URL("./music/worker.ts", import.meta.url), { type: "module" });
      const finish = (buffer?: AudioBuffer) => {
        this.#making?.done(buffer);
        this.#making = undefined;
        this.#make();
      };
      this.#worker.addEventListener("message", ({ data }: MessageEvent<Sides>) => {
        const buffer = new AudioBuffer({ numberOfChannels: 2, length: data[0].length, sampleRate: RATE });
        for (const [side, wave] of data.entries()) buffer.copyToChannel(wave, side);
        finish(buffer);
      });
      this.#worker.addEventListener("error", (event) => {
        console.error(`音を合成できません: ${this.#making?.name}`, event.message);
        finish();
      });
    }
    this.#worker.postMessage(this.#making.name);
  }

  /** この時刻の曲と、その場面の始まり */
  #scene(t: number, person: number | undefined): [Tune | "", number] {
    const [since, tune] = this.#score.tunes.findLast(([at]) => t >= at) ?? [0, ""];
    if (tune !== "hide" && tune !== "seek") return [tune, since];
    let action = this.#score.action;
    if (person !== undefined) {
      action = this.#actions.get(person) ?? actionOf(this.#score.chases.filter(([, , oni, other]) => oni === person || other === person).map(([a, b]) => [a, b]));
      this.#actions.set(person, action);
    }
    const chase = action.find(([a, b]) => t >= a && t < b);
    return chase ? ["chase", Math.max(chase[0], since)] : [tune, since];
  }

  /** 毎回の描画で呼ぶ */
  step({ t, moved, cast, person }: Now) {
    const before = this.#before;
    this.#moved += moved;
    // シークバーなどで飛んだときは、そのあいだの効果音は鳴らさない
    if (Math.abs(t - before - this.#moved) > 1) this.#jumped = true;
    const active = this.#playing && this.#on;
    // 再生を始めたすぐあとは、音の用意ができるまで待つ。そのあいだの角笛は、用意ができたら鳴らす
    if (active && !this.#jumped && this.#context?.state !== "running") return;
    [this.#before, this.#moved] = [t, 0];
    if (!active || this.#context?.state !== "running") return;
    const jumped = this.#jumped;
    this.#jumped = false;
    if (!jumped) {
      const crossed = ([at]: readonly [number, ...unknown[]]) => at >= before && at < t;
      const horn = this.#score.horns.find(crossed);
      if (horn) void this.#hit(`horn-${horn[1]}`);
      const found = this.#score.finds.some((f) => crossed(f) && (!cast || cast.includes(f[1]) || cast.includes(f[2])));
      if (found) void this.#hit("find");
    }
    const [tune, since] = this.#scene(t, person);
    // 同じ曲の中で飛んだときは、そのまま流し続ける。残り 1 分の曲だけは、終わりに合わせて流し直す
    if (tune === this.#tune && !(jumped && tune === "last")) return;
    this.#tune = tune;
    void this.#change(tune, (t - since) / TPS);
  }

  async #change(tune: Tune | "", at: number) {
    const context = this.#context!;
    const old = this.#source;
    this.#source = undefined;
    const asked = context.currentTime;
    const buffer = tune ? await this.#load(tune, true) : undefined;
    const now = context.currentTime;
    if (old) {
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0, now, FADE / 4);
      old.node.stop(now + FADE * 2);
    }
    // 合成しているあいだに、次の場面へ移っていた
    if (!buffer || this.#tune !== tune || this.#source) return;
    const gain = new GainNode(context, { gain: 0 });
    const node = new AudioBufferSourceNode(context, { buffer, loop: true });
    node.connect(gain).connect(this.#music);
    // 場面の途中から見始めたときは、曲も途中から
    node.start(now, (at + now - asked) % buffer.duration);
    gain.gain.setTargetAtTime(1, now, FADE / (old ? 4 : 8));
    this.#source = { node, gain };
  }

  async #hit(name: Effect) {
    const context = this.#context!;
    // 続けて見つけたときや早送りのときに、鳴りすぎないようにする
    if (context.currentTime - (this.#heard.get(name) ?? Number.NEGATIVE_INFINITY) < 3) return;
    this.#heard.set(name, context.currentTime);
    const asked = context.currentTime;
    const buffer = await this.#load(name, true);
    const now = context.currentTime;
    // 合成に時間がかかりすぎたら、場面とずれるので鳴らさない
    if (!buffer || now - asked > 1.5) return;
    const node = new AudioBufferSourceNode(context, { buffer });
    node.connect(this.#master);
    node.start(now);
    this.#music.gain.cancelScheduledValues(now);
    this.#music.gain.setTargetAtTime(MUSIC * 0.35, now, 0.04);
    this.#music.gain.setTargetAtTime(MUSIC, now + Math.min(0.9, buffer.duration), 0.5);
  }
}
