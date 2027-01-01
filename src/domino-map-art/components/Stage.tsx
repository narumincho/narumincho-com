import { Pause, Pickaxe, Play, RotateCcw } from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { type Fall, TICKS_PER_SECOND } from "../fall.ts";
import { decimal, t } from "../i18n.ts";
import type { Plan } from "../plan.ts";
import type { View, Viewer } from "../viewer.ts";

const VIEW_NAMES: ReadonlyArray<readonly [View, string]> = [
  ["slant", t("ななめ", "Angled", "Oblikve")],
  ["above", t("真上", "From above", "De supre")],
  ["ground", t("地上から", "From the ground", "De la grundo")],
  ["trigger", t("壊すブロック", "Block to break", "Rompota bloko")],
];
const SPEEDS = [1, 2, 4] as const;

/** 3D で見るところ。いちばん下のブロックを壊して、崩れるようすを再生できる */
export function Stage({ plan, fall }: { readonly plan?: Plan; readonly fall?: Fall }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [viewer, setViewer] = useState<Viewer>();
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const end = fall?.end ?? 0;

  useEffect(() => {
    let made: Viewer | undefined;
    let gone = false;
    // three.js は大きいので、画面を先に出してから読み込む
    import("../viewer.ts").then(({ Viewer }) => {
      if (gone || !canvas.current) return;
      made = new Viewer(canvas.current);
      setViewer(made);
    }).catch((error: unknown) => {
      console.error(error);
      setFailed(true);
    });
    return () => {
      gone = true;
      made?.dispose();
    };
  }, []);

  /** カメラを合わせた絵の大きさ。大きさが同じなら、積み方を変えても、見ているところは動かさない */
  const looked = useRef(0);
  useEffect(() => {
    if (!viewer || !plan || !fall) return;
    viewer.setPlan(plan, fall);
    setTick(0);
    setPlaying(false);
    if (looked.current !== plan.size) viewer.look("slant");
    looked.current = plan.size;
  }, [viewer, plan, fall]);

  useEffect(() => viewer?.setTick(tick), [viewer, tick]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function next(now) {
      const passed = ((now - last) / 1000) * TICKS_PER_SECOND * speed;
      last = now;
      setTick((from) => Math.min(end, from + Math.max(0, passed)));
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, end]);
  useEffect(() => {
    if (playing && tick >= end) setPlaying(false);
  }, [playing, tick, end]);

  const seconds = (ticks: number) => decimal(ticks / TICKS_PER_SECOND, 1);
  return (
    <section className="stage" aria-label={t("3D で見る", "3D view", "3D-vido")}>
      <div className="stage-screen">
        <canvas ref={canvas} aria-label={t("積んだブロックの 3D 表示。ドラッグで回し、ホイールか 2 本の指で大きさを変える", "3D view of the blocks. Drag to turn, scroll or pinch to zoom", "3D-vido de la blokoj. Trenu por turni, rulumu aŭ pinĉu por zomi")} />
        {failed
          ? <p className="stage-message">{t("このブラウザでは 3D を表示できません。設計図は保存できます。", "This browser cannot show 3D. You can still save the schematic.", "Ĉi tiu retumilo ne povas montri 3D. Vi tamen povas konservi la skemon.")}</p>
          : !viewer && <p className="stage-message">{t("3D を準備しています…", "Preparing the 3D view…", "Preparante la 3D-vidon…")}</p>}
        <div className="stage-views">
          {VIEW_NAMES.map(([view, name]) => <button key={view} type="button" className="btn btn-small" disabled={!viewer || !plan} onClick={() => viewer?.look(view)}>{name}</button>)}
        </div>
      </div>
      <div className="player">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!viewer || !plan}
          onClick={() => {
            if (!playing && tick >= end) setTick(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause size={17} /> : tick === 0 ? <Pickaxe size={17} /> : tick >= end ? <RotateCcw size={17} /> : <Play size={17} />}
          {playing
            ? t("止める", "Pause", "Paŭzi")
            : tick === 0
            ? t("いちばん下を壊す", "Break the lowest block", "Rompi la plej malaltan")
            : tick >= end
            ? t("もう一度", "Again", "Denove")
            : t("続ける", "Continue", "Daŭrigi")}
        </button>
        <input
          type="range"
          min="0"
          max={end}
          step="any"
          value={tick}
          disabled={!viewer || !plan}
          aria-label={t("壊してからの時間", "Time since breaking", "Tempo post la rompo")}
          aria-valuetext={t(`${seconds(tick)} 秒`, `${seconds(tick)} seconds`, `${seconds(tick)} sekundoj`)}
          onInput={(event) => {
            setPlaying(false);
            setTick(event.currentTarget.valueAsNumber);
          }}
        />
        <span className="time">{seconds(tick)} / {seconds(end)} {t("秒", "s", "s")}</span>
        <span className="segmented" role="group" aria-label={t("速さ", "Speed", "Rapido")}>
          {SPEEDS.map((to) => <button key={to} type="button" aria-pressed={to === speed} onClick={() => setSpeed(to)}>{to}×</button>)}
        </span>
      </div>
    </section>
  );
}
