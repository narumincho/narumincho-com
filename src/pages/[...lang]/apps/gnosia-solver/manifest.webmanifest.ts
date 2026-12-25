// GNOSIA SOLVER をホーム画面に置いたときの、名前とアイコンと開くページ
import type { APIRoute } from "astro";
import { i18n, langStaticPaths } from "../../../../i18n/lang.ts";

export const getStaticPaths = langStaticPaths;

export const GET: APIRoute = ({ url }) => {
  const { lang, t, path } = i18n(url.pathname);
  return Response.json({
    name: t(
      "GNOSIA SOLVER | グノーシア推理ソルバー",
      "GNOSIA SOLVER | Deduction tool for Gnosia",
      "GNOSIA SOLVER | Rezonilo por Gnosia",
    ),
    short_name: "GNOSIA SOLVER",
    description: t(
      "グノーシアの議論の記録から、ありえる配役を全部調べて確率を出す推理ツール",
      "A deduction tool that checks every possible role assignment from a record of a Gnosia discussion and shows the probabilities",
      "Rezonilo, kiu kontrolas ĉiujn eblajn disdonojn de roloj laŭ registro de diskuto en Gnosia kaj montras la probablojn",
    ),
    lang,
    start_url: path("/apps/gnosia-solver/"),
    scope: path("/apps/gnosia-solver/"),
    display: "standalone",
    background_color: "#0b0f19",
    theme_color: "#0b0f19",
    icons: [
      { src: "/apps/gnosia-solver/favicon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apps/gnosia-solver/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  });
};
