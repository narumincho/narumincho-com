import { LANG_NAMES, langPath, LANGS } from "../i18n/lang.ts";
import { Blueprint } from "./components/Blueprint.tsx";
import { MaskPanel } from "./components/MaskPanel.tsx";
import { Pictures } from "./components/Pictures.tsx";
import { SettingsPanel } from "./components/SettingsPanel.tsx";
import { Stage } from "./components/Stage.tsx";
import { TopViews } from "./components/TopViews.tsx";
import { lang, path, t } from "./i18n.ts";
import { useMaker } from "./state.ts";

export function App() {
  const maker = useMaker();
  const { result, problem } = maker;
  const plan = result && "plan" in result ? result : undefined;
  const error = problem ?? (result && "error" in result ? result.error : undefined);
  return (
    <>
      <header className="header">
        <img src="/apps/domino-map-art/favicon.svg" alt="" width="40" height="40" />
        <div>
          <h1>{t("ドミノ倒し地上絵メーカー", "Falling Domino Map Art Maker", "Farilo de domenaj mapbildoj")}</h1>
          <nav>
            <a href={path("/domino-map-art/")}>← {t("ナルミンチョの創作記録", "Narumincho's Creations", "Kreaĵoj de Narumincho")}</a>
            {LANGS.filter((to) => to !== lang).map((to) => (
              <a key={to} href={langPath(to, "/apps/domino-map-art/")} lang={to} hreflang={to}>{LANG_NAMES[to]}</a>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <p className="lead">
          {t(
            "好きな画像 2 枚から、いちばん下のブロックを壊すと別の絵に変わる、マイクラの 2 層の地上絵を作ります。",
            "Turn any two images into a two-layer Minecraft map art that changes into the other picture when you break the lowest block.",
            "Faru el du ajnaj bildoj dutavolan mapbildon de Minecraft, kiu ŝanĝiĝas al la alia bildo, kiam vi rompas la plej malaltan blokon.",
          )}
        </p>
        <div className="work">
          <div className="side">
            <Pictures maker={maker} />
            <MaskPanel maker={maker} />
            <SettingsPanel maker={maker} />
          </div>
          <div className="view">
            {error && <p className="error" role="alert">{error}</p>}
            <Stage {...(plan ? { plan: plan.plan, fall: plan.fall } : {})} />
            {plan && <TopViews plan={plan.plan} />}
            {plan && <Blueprint plan={plan.plan} fall={plan.fall} floorY={maker.settings.floorY} />}
          </div>
        </div>
      </main>
    </>
  );
}
