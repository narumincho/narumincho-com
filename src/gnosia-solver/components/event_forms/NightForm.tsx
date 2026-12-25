import { useState } from "preact/hooks";
import type { DisappearanceEvent } from "../../types.ts";
import { PlayerTiles } from "../ui/PlayerTiles.tsx";
import { alivePlayers, type FormProps } from "./common.tsx";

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
      <p className="form-lead">消えた人を選んでください (2人まで)</p>
      <PlayerTiles
        label="夜に消えた人"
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
        2人消えるのは、グノーシアに襲われた人のほかに、エンジニアに調べられたバグが消えた夜です。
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
            ? "だれも消えなかった"
            : `${selected.map(nameOf).join("と")}が消えた`}
        </button>
      </div>
    </>
  );
}
