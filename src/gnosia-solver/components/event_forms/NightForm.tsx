import { useState } from "preact/hooks";
import type { DisappearanceEvent } from "../../types.ts";
import { PlayerTiles } from "../ui/PlayerTiles.tsx";
import { alivePlayers, type FormProps } from "./common.tsx";
import { t } from "../../i18n.ts";

/** 夜に消えた人。だれも消えない夜も、2 人消える夜もある */
export function NightForm(
  { editing, context, onSubmit }: FormProps<DisappearanceEvent>,
) {
  const [selected, setSelected] = useState<ReadonlyArray<string>>(
    editing?.disappearedPlayerIds ?? [],
  );
  const nameOf = (id: string) =>
    context.settings.players.find((p) => p.id === id)?.name ?? id;
  return (
    <>
      <p className="form-lead">
        {t(
          "消えた人を選んでください (2人まで)",
          "Choose who disappeared (up to 2)",
          "Elektu, kiu malaperis (ĝis 2)",
        )}
      </p>
      <PlayerTiles
        label={t(
          "夜に消えた人",
          "Who disappeared in the night",
          "Kiu malaperis nokte",
        )}
        players={alivePlayers(context)}
        selected={selected}
        full={selected.length >= 2}
        onSelect={(id) =>
          setSelected(
            selected.includes(id)
              ? selected.filter((x) => x !== id)
              : [...selected, id],
          )}
      />
      <p className="note">
        {t(
          "2人消えるのは、グノーシアに襲われた人のほかに、エンジニアに調べられたバグが消えた夜です。",
          "Two people disappear on a night when, besides the person attacked by the Gnosia, the Bug was investigated by the Engineer.",
          "Du personoj malaperas en nokto, kiam, krom la atakito de Gnosia, malaperis ankaŭ la Cimo, ĉar la Inĝeniero esploris ĝin.",
        )}
      </p>
      <div className="form-foot">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            onSubmit({
              type: "DISAPPEARANCE",
              disappearedPlayerIds: selected,
              guardedPlayerId: editing?.guardedPlayerId,
            })}
        >
          {selected.length === 0
            ? t("だれも消えなかった", "No one disappeared", "Neniu malaperis")
            : t(
              `${selected.map(nameOf).join("と")}が消えた`,
              `${selected.map(nameOf).join(" and ")} disappeared`,
              `Malaperis ${selected.map(nameOf).join(" kaj ")}`,
            )}
        </button>
      </div>
    </>
  );
}
