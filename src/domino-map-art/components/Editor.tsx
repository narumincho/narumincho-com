import { Check, Download, Eraser, Hand, type LucideIcon, Maximize, PaintBucket, Pencil, Pipette, Redo2, Square, Undo2, X, ZoomIn, ZoomOut } from "lucide-preact";
import type { TargetedPointerEvent } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { paintRgba } from "../cells.ts";
import { COLORS, type Picture, type Rgb, sideOf } from "../color.ts";
import { t } from "../i18n.ts";
import { download, imageDataOf, pngOf } from "../image.ts";
import { drawBox, drawLine, fillArea, History, type Point } from "../paint.ts";

type Tool = "pen" | "box" | "fill" | "pick" | "move";

const TOOLS: ReadonlyArray<readonly [Tool, string, LucideIcon]> = [
  ["pen", t("ペン", "Pen", "Plumo"), Pencil],
  ["box", t("四角", "Box", "Kesto"), Square],
  ["fill", t("塗りつぶし", "Fill", "Plenigi"), PaintBucket],
  ["pick", t("色を拾う", "Pick color", "Preni koloron"), Pipette],
  ["move", t("動かす", "Move", "Movi"), Hand],
];
const PEN_SIZES = [1, 2, 3, 5, 9] as const;

/** 重ねて見る絵の濃さ */
const UNDERLAY = 0.45;
const MAX_SCALE = 64;

export interface Paint {
  readonly value: number;
  readonly name: string;
  readonly rgb: Rgb;
}

type EditorProps = {
  readonly title: string;
  readonly cells: Uint8Array;
  /** 前に開いたときの直しかけ。元に戻すと cells になる */
  readonly draft: Uint8Array | undefined;
  readonly paints: ReadonlyArray<Paint>;
  readonly firstPaint: number;
  readonly colorOf: (value: number, cell: number) => Rgb;
  /** 下に透かして見られる絵 */
  readonly underlays: ReadonlyArray<{ readonly name: string; readonly picture: Picture }>;
  readonly firstUnderlay?: number;
  readonly note?: string;
  readonly fileName: string;
  /** 直すたびに呼ぶ。直す前まで戻したときは undefined */
  readonly onDraft: (cells: Uint8Array | undefined) => void;
  readonly onDone: (cells: Uint8Array) => void;
  readonly onClose: () => void;
};

/** 画面の点とマスの対応。scale は 1 マスの大きさ、x と z は左上の角の位置 */
interface Place {
  scale: number;
  x: number;
  z: number;
}

/** 絵やマスクを 1 マスずつ直す画面 */
export function Editor({ title, cells: given, draft, paints, firstPaint, colorOf, underlays, firstUnderlay = -1, note, fileName, onDraft, onDone, onClose }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** 1 辺のマスの数 */
  const side = sideOf(given);
  const cells = useRef<Uint8Array>((draft ?? given).slice());
  const history = useRef(new History(draft && given));
  const place = useRef<Place>({ scale: 0, x: 0, z: 0 });
  /** 1 マスを 1 画素にした絵。塗るたびに作り直す */
  const small = useRef<HTMLCanvasElement | undefined>(undefined);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  /** いましていること。before は塗り始める前の絵 */
  const action = useRef<{ kind: "paint" | "move"; before?: Uint8Array; from?: Point; last?: Point } | undefined>(undefined);
  const hover = useRef<Point | undefined>(undefined);

  const [tool, setTool] = useState<Tool>("pen");
  const [size, setSize] = useState<number>(1);
  const [paint, setPaint] = useState(firstPaint);
  const [underlay, setUnderlay] = useState(firstUnderlay);
  /** 元に戻せるかどうかなど、画面の部品を描き直すため */
  const [, setTurn] = useState(0);
  /** 直し終えるたびに呼ぶ */
  const refresh = () => {
    setTurn((n) => n + 1);
    onDraft(history.current.canUndo ? cells.current.slice() : undefined);
  };

  const draw = () => {
    const [target, source] = [canvas.current, small.current];
    const context = target?.getContext("2d");
    if (!target || !source || !context || target.clientWidth === 0) return;
    const ratio = target.width / target.clientWidth;
    const { scale, x, z } = place.current;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, target.width, target.height);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.imageSmoothingEnabled = false;
    context.drawImage(source, x, z, side * scale, side * scale);
    if (scale >= 7) {
      // 1 マスごとの線と、16 マス (チャンク) ごとの濃い線
      for (const [step, color] of [[1, "rgb(128 128 128 / 35%)"], [16, "rgb(255 255 255 / 55%)"]] as const) {
        context.strokeStyle = color;
        context.lineWidth = 1 / ratio;
        context.beginPath();
        for (let i = 0; i <= side; i += step) {
          context.moveTo(x + i * scale, z);
          context.lineTo(x + i * scale, z + side * scale);
          context.moveTo(x, z + i * scale);
          context.lineTo(x + side * scale, z + i * scale);
        }
        context.stroke();
      }
    }
    if (hover.current && tool !== "move") {
      const width = tool === "pen" ? size : 1;
      const from = -Math.floor((width - 1) / 2);
      const box = [x + (hover.current.x + from) * scale, z + (hover.current.z + from) * scale, width * scale, width * scale] as const;
      context.lineWidth = 3;
      context.strokeStyle = "#000000";
      context.strokeRect(...box);
      context.lineWidth = 1.5;
      context.strokeStyle = "#ffffff";
      context.strokeRect(...box);
    }
  };

  /** 塗ったところを画面に出す */
  const repaint = () => {
    small.current ??= document.createElement("canvas");
    small.current.width = small.current.height = side;
    const under = underlays[underlay]?.picture;
    const rgba = paintRgba(side * side, (i) => {
      const color = colorOf(cells.current[i]!, i);
      if (!under) return color;
      const [r, g, b] = COLORS[under[i]!]!.rgb;
      return [color[0] + (r - color[0]) * UNDERLAY, color[1] + (g - color[1]) * UNDERLAY, color[2] + (b - color[2]) * UNDERLAY];
    });
    small.current.getContext("2d")!.putImageData(imageDataOf(rgba), 0, 0);
    draw();
  };

  const fit = () => {
    const target = canvas.current;
    if (!target) return;
    const scale = Math.min(target.clientWidth, target.clientHeight) / side * 0.98;
    place.current = { scale, x: (target.clientWidth - side * scale) / 2, z: (target.clientHeight - side * scale) / 2 };
    draw();
  };
  /** 画面の点 (px, py) を動かさずに、大きさを変える */
  const zoom = (times: number, px?: number, py?: number) => {
    const target = canvas.current;
    if (!target) return;
    const [cx, cy] = [px ?? target.clientWidth / 2, py ?? target.clientHeight / 2];
    const { scale, x, z } = place.current;
    const whole = Math.min(target.clientWidth, target.clientHeight) / side;
    // 小さい絵は、全体を見る大きさでも 1 マスが大きい
    const to = Math.min(Math.max(MAX_SCALE, whole), Math.max(whole / 2, scale * times));
    place.current = { scale: to, x: cx - ((cx - x) * to) / scale, z: cy - ((cy - z) * to) / scale };
    draw();
  };

  // 部品の値が変わったら、絵も描き直す
  useEffect(repaint, [underlay]);
  useEffect(draw, [tool, size]);

  // 画面の大きさが変わっても、いつも今の draw と fit を呼ぶ
  const resized = useRef<() => void>(() => {});
  resized.current = () => {
    const target = canvas.current;
    if (!target || target.clientWidth === 0) return;
    const ratio = Math.min(2, devicePixelRatio);
    target.width = Math.round(target.clientWidth * ratio);
    target.height = Math.round(target.clientHeight * ratio);
    fit();
  };
  const wheeled = useRef<(event: WheelEvent) => void>(() => {});
  wheeled.current = (event) => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * (event.deltaMode === 0 ? 0.002 : 0.06)), event.offsetX, event.offsetY);
  };
  useEffect(() => {
    dialog.current?.showModal();
    const target = canvas.current!;
    const observer = new ResizeObserver(() => resized.current());
    observer.observe(target);
    // ページが動かないように止めるので、passive にしない
    const onWheel = (event: WheelEvent) => wheeled.current(event);
    target.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      target.removeEventListener("wheel", onWheel);
    };
  }, []);

  const undo = () => {
    cells.current = history.current.undo(cells.current);
    repaint();
    refresh();
  };
  const redo = () => {
    cells.current = history.current.redo(cells.current);
    repaint();
    refresh();
  };
  const close = () => {
    if (!history.current.canUndo || confirm(t("直したところを捨てて閉じますか?", "Close and discard your changes?", "Ĉu fermi kaj forĵeti viajn ŝanĝojn?"))) onClose();
  };

  const pointOf = (event: PointerEvent): Point => {
    const { scale, x, z } = place.current;
    return { x: Math.floor((event.offsetX - x) / scale), z: Math.floor((event.offsetY - z) / scale) };
  };
  const paintTo = (point: Point) => {
    const now = action.current;
    if (now?.kind !== "paint" || !now.before || !now.from) return;
    if (tool === "box") {
      cells.current.set(now.before);
      drawBox(cells.current, now.from, point, paint);
    } else {
      drawLine(cells.current, now.last ?? point, point, size, paint);
      now.last = point;
    }
    repaint();
  };
  /** 塗りかけなら、記録して終える。cancel なら、塗る前に戻す */
  const finish = (cancel: boolean) => {
    const before = action.current?.before;
    action.current = undefined;
    if (!before) return;
    if (cancel) {
      cells.current.set(before);
      repaint();
    } else {
      history.current.record(before, cells.current);
    }
    refresh();
  };

  const onPointerDown = (event: TargetedPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.offsetX, y: event.offsetY });
    if (pointers.current.size > 1 || tool === "move" || event.button === 1) {
      // 2 本目の指が触れたら、塗らずに、動かすことと大きさを変えることにする
      finish(true);
      action.current = { kind: "move" };
      event.preventDefault();
      return;
    }
    if (event.button !== 0) return;
    const point = pointOf(event);
    hover.current = point;
    const inside = point.x >= 0 && point.z >= 0 && point.x < side && point.z < side;
    if (tool === "pick") {
      if (!inside) return;
      setPaint(cells.current[point.z * side + point.x]!);
      setTool("pen");
      return;
    }
    const before = cells.current.slice();
    if (tool === "fill") {
      fillArea(cells.current, point, paint);
      history.current.record(before, cells.current);
      repaint();
      refresh();
      return;
    }
    action.current = { kind: "paint", before, from: point };
    paintTo(point);
  };
  const onPointerMove = (event: PointerEvent) => {
    const old = pointers.current.get(event.pointerId);
    const now = { x: event.offsetX, y: event.offsetY };
    hover.current = event.pointerType === "touch" ? undefined : pointOf(event);
    if (old && action.current?.kind === "move") {
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
      const middle = (p: { x: number; y: number }) => (other ? { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 } : p);
      const [a, b] = [middle(old), middle(now)];
      place.current.x += b.x - a.x;
      place.current.z += b.y - a.y;
      pointers.current.set(event.pointerId, now);
      if (other) zoom(Math.max(1, Math.hypot(now.x - other.x, now.y - other.y)) / Math.max(1, Math.hypot(old.x - other.x, old.y - other.y)), b.x, b.y);
      else draw();
      return;
    }
    if (old) pointers.current.set(event.pointerId, now);
    if (action.current?.kind === "paint") paintTo(pointOf(event));
    else draw();
  };
  const onPointerUp = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId);
    // 2 本の指の片方を離しても、残りの指で塗り始めない
    if (action.current?.kind === "move" && pointers.current.size > 0) return;
    finish(event.type === "pointercancel");
  };

  const current = paints.find(({ value }) => value === paint);
  return (
    <dialog
      ref={dialog}
      className="editor"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        if (!(event.ctrlKey || event.metaKey) || action.current) return;
        const key = event.key.toLowerCase();
        if (key !== "z" && key !== "y") return;
        event.preventDefault();
        if (key === "y" || event.shiftKey) redo();
        else undo();
      }}
    >
      <header className="editor-head">
        <h2>{title}</h2>
        <button type="button" className="btn btn-icon" disabled={!history.current.canUndo} onClick={undo} title={t("元に戻す (Ctrl+Z)", "Undo (Ctrl+Z)", "Malfari (Ctrl+Z)")} aria-label={t("元に戻す", "Undo", "Malfari")}>
          <Undo2 size={18} />
        </button>
        <button type="button" className="btn btn-icon" disabled={!history.current.canRedo} onClick={redo} title={t("やり直す (Ctrl+Y)", "Redo (Ctrl+Y)", "Refari (Ctrl+Y)")} aria-label={t("やり直す", "Redo", "Refari")}>
          <Redo2 size={18} />
        </button>
        <span className="editor-actions">
          <button type="button" className="btn" onClick={close}>
            <X size={17} />
            {t("やめる", "Cancel", "Nuligi")}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onDone(cells.current)}>
            <Check size={17} />
            {t("完了", "Done", "Preta")}
          </button>
        </span>
      </header>
      <div className="editor-screen">
        <canvas
          ref={canvas}
          className={`tool-${tool}`}
          aria-label={t("1 マスずつ塗るところ。ホイールか 2 本の指で大きさを変える", "Paint cell by cell. Scroll or pinch to zoom", "Pentru po unu ĉelo. Rulumu aŭ pinĉu por zomi")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => {
            hover.current = undefined;
            draw();
          }}
        />
        <span className="editor-zoom">
          <button type="button" className="btn btn-icon" onClick={() => zoom(1.5)} aria-label={t("大きくする", "Zoom in", "Pligrandigi")}>
            <ZoomIn size={18} />
          </button>
          <button type="button" className="btn btn-icon" onClick={() => zoom(1 / 1.5)} aria-label={t("小さくする", "Zoom out", "Malgrandigi")}>
            <ZoomOut size={18} />
          </button>
          <button type="button" className="btn btn-icon" onClick={fit} aria-label={t("全体を見る", "Fit to screen", "Montri ĉion")}>
            <Maximize size={18} />
          </button>
        </span>
      </div>
      <div className="editor-tools">
        <div className="tools" role="group" aria-label={t("道具", "Tools", "Iloj")}>
          {TOOLS.map(([id, name, Icon]) => (
            <button key={id} type="button" className="btn btn-small" aria-pressed={id === tool} onClick={() => setTool(id)}>
              <Icon size={16} />
              {name}
            </button>
          ))}
        </div>
        <div className="field" role="group" aria-label={t("ペンの太さ", "Pen size", "Dikeco de la plumo")}>
          <span>{t("ペンの太さ", "Pen size", "Dikeco de la plumo")}</span>
          <span className="segmented">
            {PEN_SIZES.map((to) => (
              <button
                key={to}
                type="button"
                aria-pressed={to === size}
                onClick={() => {
                  setSize(to);
                  setTool("pen");
                }}
              >
                {to}
              </button>
            ))}
          </span>
        </div>
        <div className="paints" role="group" aria-label={t("塗るもの", "Paint", "Farbo")}>
          {paints.map(({ value, name, rgb }) => (
            <button
              key={value}
              type="button"
              className="paint"
              aria-pressed={value === paint}
              aria-label={name}
              title={name}
              onClick={() => {
                setPaint(value);
                if (tool === "pick" || tool === "move") setTool("pen");
              }}
            >
              <span style={{ background: `rgb(${rgb.join(" ")})` }} />
              {paints.length <= 4 && name}
            </button>
          ))}
        </div>
        {paints.length > 4 && <p className="note">{current?.name}</p>}
        {note && <p className="note">{note}</p>}
        <div className="field" role="group" aria-label={t("重ねて見る", "Show underneath", "Montri sube")}>
          <span>{t("重ねて見る", "Show underneath", "Montri sube")}</span>
          <span className="segmented">
            {[{ name: t("なし", "None", "Nenio") }, ...underlays].map(({ name }, i) => <button key={name} type="button" aria-pressed={i - 1 === underlay} onClick={() => setUnderlay(i - 1)}>{name}</button>)}
          </span>
        </div>
        <div className="buttons">
          <button
            type="button"
            className="btn btn-small"
            onClick={() => {
              const before = cells.current.slice();
              cells.current.fill(paint);
              history.current.record(before, cells.current);
              repaint();
              refresh();
            }}
          >
            <Eraser size={16} />
            {t("全部をこれで塗る", "Fill everything", "Plenigi ĉion")}
          </button>
          <button type="button" className="btn btn-small" onClick={async () => download(await pngOf(paintRgba(side * side, (i) => colorOf(cells.current[i]!, i))), "image/png", fileName)}>
            <Download size={16} />
            {t("PNG で保存", "Save as PNG", "Konservi kiel PNG")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
