import { useState } from "preact/hooks";
import type { DefiniteLieEvent } from "../../types.ts";
import { PlayerTiles } from "../ui/PlayerTiles.tsx";
import { type FormProps, PlayerSelect, SaveButton } from "./common.tsx";
import { t } from "../../i18n.ts";

/** 自分で気づいた嘘と、ほかの人が教えてくれた嘘 */
export function LieForm(
  { editing, context, initial, onSubmit }: FormProps<DefiniteLieEvent>,
) {
  const { settings: { players }, statuses } = context;
  const [witnessId, setWitnessId] = useState(
    editing?.witnessId || initial.witnessId || "player",
  );
  const [selected, setSelected] = useState(editing?.targetId);
  const isMine = witnessId === "player";
  const isAlive = (id: string) => (statuses[id] ?? "ALIVE") === "ALIVE";
  // 生きている人を先に並べる
  const targets = players
    .filter((p) => p.id !== witnessId)
    .toSorted((a, b) => Number(isAlive(b.id)) - Number(isAlive(a.id)));

  const submit = (targetId: string) =>
    onSubmit({ type: "DEFINITE_LIE", targetId, witnessId });

  return (
    <>
      {(!isMine || editing) && (
        <PlayerSelect
          label={editing
            ? t(
              "嘘に気づいた人",
              "Who noticed the lie",
              "Kiu rimarkis la mensogon",
            )
            : t(
              "嘘を教えてくれた人",
              "Who told you about the lie",
              "Kiu rakontis pri la mensogo",
            )}
          players={editing ? players : players.filter((p) => p.id !== "player")}
          value={witnessId}
          onChange={(id) => {
            setWitnessId(id);
            if (selected === id) setSelected(undefined);
          }}
        />
      )}
      <p className="form-lead">
        {t(
          "嘘をついた人を選んでください",
          "Choose who lied",
          "Elektu, kiu mensogis",
        )}
      </p>
      <PlayerTiles
        label={t("嘘をついた人", "Who lied", "Kiu mensogis")}
        players={targets}
        statuses={statuses}
        selected={selected ? [selected] : []}
        onSelect={(id) => editing ? setSelected(id) : submit(id)}
      />
      <p className="note">
        {isMine
          ? t(
            "自分で気づいた嘘は確かなので、その人は敵 (グノーシア・AC主義者・バグ) に決まります。",
            "A lie you noticed yourself is certain, so that person must be an enemy (Gnosia, AC Follower or Bug).",
            "Mensogo, kiun vi mem rimarkis, estas certa, do tiu persono devas esti malamiko (Gnosia, AC-ano aŭ Cimo).",
          )
          : t(
            "教えてくれた人が人間なら、嘘をついた人は敵です。教えてくれた人が敵なら、作り話かもしれません。",
            "If the person who told you is on the human side, the liar is an enemy. If they are an enemy, they may have made it up.",
            "Se la rakontinto estas sur la homa flanko, la mensoginto estas malamiko. Se la rakontinto estas malamiko, eble tio estas elpensaĵo.",
          )}
      </p>
      <SaveButton
        show={editing !== undefined}
        disabled={!selected}
        onSave={() => selected && submit(selected)}
      />
    </>
  );
}
