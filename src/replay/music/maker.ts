// 曲と効果音を、裏 (Web Worker) で合成して貯めておく
import type { Piece } from "./list.ts";
import { RATE, type Sides } from "./synth.ts";
import type { Effect } from "./tunes.ts";

/** 同時に合成する数 */
const HANDS = 2;
/** 貯めておく曲の数。1 曲で 30 MB ほどになるので、1 つの版の分だけにして、長く使っていないものから捨てる */
const KEEP = 6;

interface Making {
  name: Piece | Effect;
  done: (buffer: AudioBuffer | undefined) => void;
}
/** 音を合成する人 */
interface Hand {
  worker?: Worker | undefined;
  making?: Making | undefined;
}

export class Maker {
  readonly #hands: Hand[] = Array.from({ length: HANDS }, () => ({}));
  /** これから合成する音。先に要るものから順 */
  readonly #queue: Making[] = [];
  readonly #ready = new Set<Piece | Effect>();
  readonly #buffers = new Map<Piece | Effect, Promise<AudioBuffer | undefined>>();

  /** 作り終わっていて、すぐ鳴らせるか */
  ready(name: Piece | Effect): boolean { return this.#ready.has(name); }
  /** 音を用意する。まだ作っていなければ順番待ちに入れ、first なら、いちばん先に作る。作れないか、待つあいだに捨てられたら undefined */
  load(name: Piece | Effect, first = false): Promise<AudioBuffer | undefined> {
    const buffer = this.#buffers.get(name) ?? new Promise<AudioBuffer | undefined>((done) => this.#queue.push({ name, done }));
    // 最後に使った順に並べておく
    this.#buffers.delete(name);
    this.#buffers.set(name, buffer);
    for (const old of [...this.#buffers.keys()].filter((key) => key.includes("/")).slice(0, -KEEP)) {
      this.#buffers.delete(old);
      this.#ready.delete(old);
      const waiting = this.#queue.findIndex((making) => making.name === old);
      if (waiting >= 0) this.#queue.splice(waiting, 1)[0]!.done(undefined);
    }
    if (first) this.#queue.sort((a, b) => Number(b.name === name) - Number(a.name === name));
    this.#make();
    return buffer;
  }
  /** 手の空いている人に、順番の来た音を合成してもらう */
  #make() {
    for (const hand of this.#hands) {
      if (hand.making) continue;
      hand.making = this.#queue.shift();
      if (hand.making) this.#ask(hand).postMessage(hand.making.name);
      else {
        hand.worker?.terminate();
        hand.worker = undefined;
      }
    }
  }
  #ask(hand: Hand): Worker {
    if (hand.worker) return hand.worker;
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    hand.worker = worker;
    const finish = (buffer?: AudioBuffer) => {
      if (buffer && hand.making && this.#buffers.has(hand.making.name)) this.#ready.add(hand.making.name);
      hand.making?.done(buffer);
      hand.making = undefined;
      this.#make();
    };
    worker.addEventListener("message", ({ data }: MessageEvent<Sides>) => {
      const buffer = new AudioBuffer({ numberOfChannels: 2, length: data[0].length, sampleRate: RATE });
      for (const [side, wave] of data.entries()) buffer.copyToChannel(wave, side);
      finish(buffer);
    });
    worker.addEventListener("error", (event) => {
      console.error(`音を合成できません: ${hand.making?.name}`, event.message);
      finish();
    });
    return worker;
  }
}
