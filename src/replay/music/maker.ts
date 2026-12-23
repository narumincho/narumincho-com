// 曲と効果音を、裏 (Web Worker) で合成して貯めておく
import type { Tune } from "../data.ts";
import { RATE, type Sides } from "./synth.ts";
import type { Effect } from "./tunes.ts";

/** 同時に合成する数 */
const HANDS = 2;

interface Making {
  name: Tune | Effect;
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
  readonly #buffers = new Map<Tune | Effect, Promise<AudioBuffer | undefined>>();

  /** 音を用意する。まだ作っていなければ順番待ちに入れ、first なら、いちばん先に作る。作れなければ undefined */
  load(name: Tune | Effect, first = false): Promise<AudioBuffer | undefined> {
    let buffer = this.#buffers.get(name);
    if (!buffer) {
      buffer = new Promise((done) => this.#queue.push({ name, done }));
      this.#buffers.set(name, buffer);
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
