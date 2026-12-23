// 曲を流し、次の曲と重ねて入れ替え、効果音のあいだは曲を下げる。リプレイ (sound.ts) と、曲を聴く画面 (jukebox.ts) で使う
import { RATE } from "./synth.ts";
import type { Effect } from "./tunes.ts";

/**
 * 曲を入れ替えるときの、前の曲が消える速さと、次の曲が出てくる速さ [秒]。
 * scene は場面が変わるとき、chase は追いかけが始まるとき、alone は前の曲がないとき、cut は聴いている人が押して移るとき
 */
const FADES = { scene: [0.5, 0.6], chase: [0.12, 0.02], alone: [0, 0.2], cut: [0.03, 0.02] } as const;
/** 曲の大きさ。効果音より小さくする */
const MUSIC = 0.8;

export class Deck {
  readonly #context = new AudioContext({ sampleRate: RATE });
  /** 全体の音量 */
  readonly #master = new GainNode(this.#context, { gain: 0 });
  /** 曲だけの音量 */
  readonly #music = new GainNode(this.#context, { gain: MUSIC });
  #sleep = 0;
  /** いま流している曲。from は、曲の頭にあたる時刻 */
  #source: { node: AudioBufferSourceNode; gain: GainNode; from: number } | undefined;

  constructor() {
    this.#music.connect(this.#master).connect(this.#context.destination);
  }

  get running(): boolean { return this.#context.state === "running"; }
  /** 音の時計 [秒]。止めているあいだは進まない */
  get now(): number { return this.#context.currentTime; }
  /** 流している曲の、頭からの時間 [秒]。繰り返しても戻さない */
  get position(): number | undefined { return this.#source && this.now - this.#source.from; }

  /** 音量 (0〜1)。0 にすると止まり、戻すと続きから流れる */
  set volume(v: number) {
    clearTimeout(this.#sleep);
    if (v > 0) void this.#context.resume();
    // ぷつっと切れないように、小さくしてから止める
    else this.#sleep = window.setTimeout(() => void this.#context.suspend(), 250);
    // 耳には、2 乗したほうがつまみの動きに合って聞こえる
    this.#master.gain.setTargetAtTime(v ** 2, this.now, 0.05);
  }

  /** 曲を at 秒のところから、繰り返し流す。buffer が無ければ、前の曲を消すだけ */
  play(buffer: AudioBuffer | undefined, at = 0, fade: keyof typeof FADES = "scene") {
    const old = this.#source;
    this.#source = undefined;
    const now = this.now;
    const [out, up] = FADES[fade];
    if (old) {
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0, now, out);
      old.node.stop(now + out * 8);
    }
    if (!buffer) return;
    const gain = new GainNode(this.#context, { gain: 0 });
    const node = new AudioBufferSourceNode(this.#context, { buffer, loop: true });
    node.connect(gain).connect(this.#music);
    node.start(now, at % buffer.duration);
    gain.gain.setTargetAtTime(1, now, up);
    this.#source = { node, gain, from: now - at };
  }

  /** 流している曲を、頭から at 秒のところで終わらせる。次の頭が聞こえないように、その前から消していく */
  finish(at: number) {
    if (!this.#source) return;
    const { node, gain, from } = this.#source;
    gain.gain.setTargetAtTime(0, Math.max(this.now, from + at - 0.9), 0.2);
    node.stop(from + at);
  }

  /** 効果音を鳴らす */
  hit(name: Effect, buffer: AudioBuffer) {
    const now = this.now;
    const node = new AudioBufferSourceNode(this.#context, { buffer });
    node.connect(this.#master);
    node.start(now);
    // 見つけたときは、曲が一瞬止まったように聞かせる
    const [quiet, down, wait, up] = name === "find" ? [0.08, 0.015, 0.45, 0.35] : [0.35, 0.04, 0.9, 0.5];
    this.#music.gain.cancelScheduledValues(now);
    this.#music.gain.setTargetAtTime(MUSIC * quiet, now, down);
    this.#music.gain.setTargetAtTime(MUSIC, now + wait, up);
  }
}
