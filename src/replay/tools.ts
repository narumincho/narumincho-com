// リプレイの画面 (viewer.ts と、そこから使う部品) で使う、小さな道具

/** 1 秒の tick の数 */
export const TPS = 20;
export const RAD = Math.PI / 180;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const time = (ticks: number) => {
  const s = Math.max(0, Math.floor(ticks / TPS));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export const root = document.querySelector<HTMLElement>("[data-replay]")!;
/** 回によっては無い部品 */
export const find = <T extends HTMLElement = HTMLElement>(name: string): T | null => root.querySelector<T>(`[data-r="${name}"]`);
export const $ = <T extends HTMLElement = HTMLElement>(name: string): T => {
  const e = find<T>(name);
  if (!e) throw new Error(`${name} がありません`);
  return e;
};
/** 最初の子の要素 */
export const firstChildOf = (parent: HTMLElement): HTMLElement => {
  const child = parent.firstElementChild;
  if (!(child instanceof HTMLElement)) throw new Error("子の要素がありません");
  return child;
};
/** 操作したところを含む、いちばん近い要素 */
export const closestOf = ({ target }: Event, selector: string): HTMLElement | null => (target instanceof Element ? target.closest<HTMLElement>(selector) : null);
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};
export const button = (text: string, onClick: () => void, className = "") => {
  const b = el("button", className, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
};

/** 3D 表示のまんなかに出す知らせ。空文字で消える */
export const message = $("message");
export const say = (text: string) => {
  message.hidden = text === "";
  message.textContent = text;
};
