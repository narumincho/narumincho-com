import { useEffect, useState } from "preact/hooks";
import type { AdviceInput, AdviceResult } from "./advice.ts";
import type { AdviceMessage } from "./worker.ts";

export type AdviceState =
  | { readonly state: "running"; readonly done: number }
  | { readonly state: "done"; readonly result: AdviceResult }
  | { readonly state: "failed" };

/** おすすめを別のスレッドで計算する。記録や視点が変わったら、前の計算はやめて、やり直す */
export function useAdvice(input: AdviceInput): AdviceState {
  const [state, setState] = useState<AdviceState>({
    state: "running",
    done: 0,
  });
  const { settings, events, options, aliveIds } = input;
  useEffect(() => {
    setState({ state: "running", done: 0 });
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }: MessageEvent<AdviceMessage>) =>
        setState(
          data.type === "result"
            ? { state: "done", result: data.result }
            : { state: "running", done: data.done },
        );
      worker.onerror = () => setState({ state: "failed" });
      worker.postMessage({ settings, events, options, aliveIds });
    } catch {
      setState({ state: "failed" });
    }
    return () => worker?.terminate();
  }, [settings, events, options, aliveIds]);
  return state;
}
