import { ArrowUpDown, Globe, Redo2, Settings, Undo2 } from "lucide-preact";
import type { GameStore } from "../state/store.ts";
import { formatWithSpaces } from "../utils/format.ts";
import { GitHubIcon } from "./icons/GitHubIcon.tsx";

/** このアプリのソースコード */
const SOURCE_URL =
  "https://github.com/narumincho/narumincho-com/tree/main/src/gnosia-solver";

type HeaderProps = {
  readonly store: GameStore;
  readonly onOpenSetup: () => void;
  readonly onOpenWorlds: () => void;
  readonly onOpenSaveLoad: () => void;
};

export function Header(
  { store, onOpenSetup, onOpenWorlds, onOpenSaveLoad }: HeaderProps,
) {
  const { undoLabel, redoLabel, solverResult } = store;
  return (
    <header className="header">
      <img
        src="/apps/gnosia-solver/favicon.svg"
        alt=""
        width="34"
        height="34"
      />
      <div className="header-title">
        <h1>GNOSIA SOLVER</h1>
        <a href="/gnosia-solver/">← ナルミンチョの創作記録</a>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="btn btn-icon"
          disabled={undoLabel === undefined}
          onClick={store.undo}
          title={undoLabel ? `元に戻す: ${undoLabel} (Ctrl+Z)` : "元に戻す"}
          aria-label="元に戻す"
        >
          <Undo2 size={17} />
        </button>
        <button
          type="button"
          className="btn btn-icon"
          disabled={redoLabel === undefined}
          onClick={store.redo}
          title={redoLabel ? `やり直す: ${redoLabel} (Ctrl+Y)` : "やり直す"}
          aria-label="やり直す"
        >
          <Redo2 size={17} />
        </button>
        <button
          type="button"
          className="btn btn-worlds"
          onClick={onOpenWorlds}
          title="記録どおりになる配役の一覧を見る"
        >
          <Globe size={16} />
          <span className="btn-label">可能世界</span>
          <span>
            <b>{formatWithSpaces(solverResult.totalPossibleWorlds)}</b>通り
          </span>
        </button>
        <button
          type="button"
          className="btn"
          onClick={onOpenSaveLoad}
          aria-label="保存と読み込み"
        >
          <ArrowUpDown size={16} />
          <span className="btn-label">保存と読み込み</span>
        </button>
        <button
          type="button"
          className="btn"
          onClick={onOpenSetup}
          aria-label="ゲーム設定"
        >
          <Settings size={16} />
          <span className="btn-label">ゲーム設定</span>
        </button>
        <a
          href={SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-icon btn-github"
          title="ソースコード (GitHub)"
          aria-label="ソースコード (GitHub)"
        >
          <GitHubIcon size={17} />
        </a>
      </div>
    </header>
  );
}
