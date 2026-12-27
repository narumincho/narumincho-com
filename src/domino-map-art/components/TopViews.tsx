import { useMemo, useState } from "preact/hooks";
import { topView } from "../blocks.ts";
import { t } from "../i18n.ts";
import type { Plan } from "../plan.ts";
import { PictureCanvas } from "./PictureCanvas.tsx";

/** 地図に描いたときの、落ちる前と後の絵 */
export function TopViews({ plan }: { readonly plan: Plan }) {
  const [shade, setShade] = useState(false);
  const { picture, heights } = useMemo(() => topView(plan), [plan]);
  const beforeName = t("落ちる前", "Before", "Antaŭe");
  const afterName = t("落ちたあと", "After", "Poste");
  return (
    <section className="panel">
      <h2>{t("地図での見え方", "How it looks on a map", "Kiel ĝi aspektas sur mapo")}</h2>
      <div className="maps">
        <figure>
          <PictureCanvas picture={picture} {...(shade ? { heights } : {})} label={beforeName} />
          <figcaption>{beforeName}</figcaption>
        </figure>
        <figure>
          <PictureCanvas picture={plan.after} label={afterName} />
          <figcaption>{afterName}</figcaption>
        </figure>
      </div>
      <label className="check">
        <input type="checkbox" checked={shade} onChange={(event) => setShade(event.currentTarget.checked)} />
        <span>
          {t("高さの違いで付く影も見る", "Show the shading caused by height", "Montri ankaŭ la ombrojn pro la alto")}
          <small>
            {t(
              "落ちる前は、北隣より高いマスが明るく、低いマスが暗く描かれます。落ちたあとは平らなので、影は付きません",
              "Before the fall, blocks higher than their north neighbor are drawn lighter, and lower ones darker. After the fall it is flat, so there is no shading",
              "Antaŭ la falo, blokoj pli altaj ol la norda najbaro estas pli helaj, kaj pli malaltaj pli malhelaj. Post la falo ĉio estas ebena, do sen ombroj",
            )}
          </small>
        </span>
      </label>
    </section>
  );
}
