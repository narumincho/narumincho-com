import { ArrowUpDown, Globe, Redo2, Settings, Undo2 } from "lucide-preact";
import type { GameStore } from "../state/store.ts";
import type { ViewStore } from "../state/view.ts";
import { LANG_NAMES, langPath, LANGS } from "../../i18n/lang.ts";
import { formatWithSpaces } from "../utils/format.ts";
import { GitHubIcon } from "./icons/GitHubIcon.tsx";
import { ViewTools } from "./ViewTools.tsx";
import { lang, path, t } from "../i18n.ts";

/** このアプリのソースコード */
const SOURCE_URL =
  "https://github.com/narumincho/narumincho-com/tree/main/src/gnosia-solver";

type HeaderProps = {
  readonly store: GameStore;
  readonly viewStore: ViewStore;
  readonly onOpenSetup: () => void;
  readonly onOpenWorlds: () => void;
  readonly onOpenSaveLoad: () => void;
};

export function Header(
  { store, viewStore, onOpenSetup, onOpenWorlds, onOpenSaveLoad }: HeaderProps,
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
        <nav>
          <a href={path("/gnosia-solver/")}>
            ← {t(
              "ナルミンチョの創作記録",
              "Narumincho's Creations",
              "Kreaĵoj de Narumincho",
            )}
          </a>
          {LANGS.filter((to) => to !== lang).map((to) => (
            <a
              key={to}
              href={langPath(to, "/apps/gnosia-solver/")}
              lang={to}
              hreflang={to}
            >
              {LANG_NAMES[to]}
            </a>
          ))}
        </nav>
      </div>

      <ViewTools {...viewStore} />

      <div className="header-actions">
        <button
          type="button"
          className="btn btn-icon"
          disabled={undoLabel === undefined}
          onClick={store.undo}
          title={undoLabel
            ? `${t("元に戻す", "Undo", "Malfari")}: ${undoLabel} (Ctrl+Z)`
            : t("元に戻す", "Undo", "Malfari")}
          aria-label={t("元に戻す", "Undo", "Malfari")}
        >
          <Undo2 size={17} />
        </button>
        <button
          type="button"
          className="btn btn-icon"
          disabled={redoLabel === undefined}
          onClick={store.redo}
          title={redoLabel
            ? `${t("やり直す", "Redo", "Refari")}: ${redoLabel} (Ctrl+Y)`
            : t("やり直す", "Redo", "Refari")}
          aria-label={t("やり直す", "Redo", "Refari")}
        >
          <Redo2 size={17} />
        </button>
        <button
          type="button"
          className="btn btn-worlds"
          onClick={onOpenWorlds}
          title={t(
            "記録どおりになる配役の一覧を見る",
            "See the role assignments that fit the record",
            "Vidi la disdonojn de roloj, kiuj kongruas kun la registro",
          )}
        >
          <Globe size={16} />
          <span className="btn-label">
            {t("可能世界", "Possible worlds", "Eblaj mondoj")}
          </span>
          <span>
            <b>{formatWithSpaces(solverResult.totalPossibleWorlds)}</b>
            {t("通り", "", "")}
          </span>
        </button>
        <button
          type="button"
          className="btn"
          onClick={onOpenSaveLoad}
          aria-label={t(
            "保存と読み込み",
            "Save and load",
            "Konservi kaj ŝargi",
          )}
        >
          <ArrowUpDown size={16} />
          <span className="btn-label">
            {t("保存と読み込み", "Save and load", "Konservi kaj ŝargi")}
          </span>
        </button>
        <button
          type="button"
          className="btn"
          onClick={onOpenSetup}
          aria-label={t("ゲーム設定", "Game settings", "Agordoj de la ludo")}
        >
          <Settings size={16} />
          <span className="btn-label">
            {t("ゲーム設定", "Game settings", "Agordoj")}
          </span>
        </button>
        <a
          href={SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-icon btn-github"
          title={t(
            "ソースコード (GitHub)",
            "Source code (GitHub)",
            "Fontkodo (GitHub)",
          )}
          aria-label={t(
            "ソースコード (GitHub)",
            "Source code (GitHub)",
            "Fontkodo (GitHub)",
          )}
        >
          <GitHubIcon size={17} />
        </a>
      </div>
    </header>
  );
}
