// おすすめの計算は、記録が多いと何秒もかかるので、画面を止めないように別のスレッドで行う
import { type AdviceInput, type AdviceResult, advise } from "./advice.ts";

export type AdviceMessage =
  | { readonly type: "progress"; readonly done: number }
  | { readonly type: "result"; readonly result: AdviceResult };

const send = (message: AdviceMessage) => postMessage(message);

addEventListener("message", (e: MessageEvent<AdviceInput>) => {
  send({
    type: "result",
    result: advise(e.data, (done) => send({ type: "progress", done })),
  });
});
