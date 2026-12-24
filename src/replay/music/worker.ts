// 名前を受け取り、その曲や効果音を合成して返す。画面の動きを止めないように、裏で動かす
import type { Piece } from "./list.ts";
import { type Effect, make } from "./tunes.ts";

addEventListener("message", ({ data }: MessageEvent<Piece | Effect>) => {
  const sides = make(data);
  postMessage(sides, { transfer: sides.map((w) => w.buffer) });
});
