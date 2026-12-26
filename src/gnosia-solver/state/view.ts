import { useState } from "preact/hooks";

/** 人の並べ方。card は円グラフのカード、list は帯グラフの行 */
export type Layout = "card" | "list";

type Order = "seat" | "enemy";

export type View = { readonly layout: Layout; readonly order: Order };

const VIEW_KEY = "gnosia-solver:view";

/** 前に選んだ見せ方。はじめは、狭い画面なら一覧、広い画面ならカード */
function loadView(): View {
  const fallback: View = {
    layout: matchMedia("(width <= 680px)").matches ? "list" : "card",
    order: "seat",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}") as Partial<
      View
    >;
    return {
      layout: saved.layout === "card" || saved.layout === "list"
        ? saved.layout
        : fallback.layout,
      order: saved.order === "enemy" ? "enemy" : fallback.order,
    };
  } catch {
    return fallback;
  }
}

export type ViewStore = {
  readonly view: View;
  readonly changeView: (next: Partial<View>) => void;
};

export function useView(): ViewStore {
  const [view, setView] = useState(loadView);
  return {
    view,
    changeView: (next) => {
      const merged = { ...view, ...next };
      setView(merged);
      try {
        localStorage.setItem(VIEW_KEY, JSON.stringify(merged));
      } catch {
        // 保存できなくても、開いているあいだは使える
      }
    },
  };
}
