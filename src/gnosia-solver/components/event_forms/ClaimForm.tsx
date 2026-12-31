import { useState } from "preact/hooks";
import {
  CLAIMED_ROLES,
  type ClaimedRole,
  type COEvent,
  ROLE_DEFINITIONS,
} from "../../types.ts";
import { PlayerTiles } from "../ui/PlayerTiles.tsx";
import { alivePlayers, type FormProps, SaveButton } from "./common.tsx";
import { t } from "../../i18n.ts";

/** 名乗り出 (CO)。留守番だけは 2 人を選ぶ */
export function ClaimForm(
  { editing, context, initial, onSubmit }: FormProps<COEvent>,
) {
  const { settings: { roles }, claimedRoles } = context;
  const [role, setRole] = useState<ClaimedRole>(
    editing?.claimedRole ?? initial.claimedRole ?? "ENGINEER",
  );
  const [selected, setSelected] = useState<ReadonlyArray<string>>(
    editing
      ? [
        editing.playerId,
        ...(editing.partnerPlayerId ? [editing.partnerPlayerId] : []),
      ]
      : initial.playerId
      ? [initial.playerId]
      : [],
  );
  const needed = role === "GUARD_DUTY" ? 2 : 1;
  const candidates = alivePlayers(context).filter((p) =>
    (claimedRoles[p.id] ?? []).length === 0
  );

  const submit = (ids: ReadonlyArray<string>) => {
    const [playerId, partnerPlayerId] = ids;
    if (playerId === undefined || ids.length !== needed) return;
    onSubmit({
      type: "CO",
      playerId,
      claimedRole: role,
      ...(partnerPlayerId === undefined ? {} : { partnerPlayerId }),
    });
  };
  const select = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((x) => x !== id)
      : needed === 1
      ? [id]
      : [...selected, id];
    setSelected(next);
    if (!editing) submit(next);
  };

  return (
    <>
      {editing && (
        <label className="field">
          <span>{t("名乗った役職", "Claimed role", "Deklarita rolo")}</span>
          <select
            value={role}
            onChange={(e) => {
              const { value } = e.currentTarget;
              setRole(CLAIMED_ROLES.find((claimed) => claimed === value)!);
              setSelected(selected.slice(0, 1));
            }}
          >
            {([
              ["ENGINEER", roles.hasEngineer],
              ["DOCTOR", roles.hasDoctor],
              ["GUARD_DUTY", roles.hasGuardDuty],
            ] as const).filter(([value, exists]) => exists || value === role)
              .map(([value]) => (
                <option key={value} value={value}>
                  {ROLE_DEFINITIONS[value].name}
                </option>
              ))}
          </select>
        </label>
      )}
      <p className="form-lead">
        {needed === 2
          ? t(
            `いっしょに名乗り出た2人を選んでください (${selected.length}/2人)`,
            `Choose the two people who claimed it together (${selected.length}/2)`,
            `Elektu la du personojn, kiuj deklaris ĝin kune (${selected.length}/2)`,
          )
          : t(
            "名乗り出た人を選んでください",
            "Choose who claimed the role",
            "Elektu, kiu deklaris la rolon",
          )}
      </p>
      <PlayerTiles
        label={t(
          "名乗り出た人",
          "Who claimed the role",
          "Kiu deklaris la rolon",
        )}
        players={candidates}
        selected={selected}
        full={needed === 2 && selected.length >= 2}
        empty={t(
          "生きている人は、全員がもう名乗り出ています",
          "Everyone alive has already claimed a role",
          "Ĉiuj vivantoj jam deklaris rolon",
        )}
        onSelect={select}
      />
      <SaveButton
        show={editing !== undefined}
        disabled={selected.length !== needed}
        onSave={() => submit(selected)}
      />
    </>
  );
}
