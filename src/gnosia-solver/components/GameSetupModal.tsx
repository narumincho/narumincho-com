import { useState } from "preact/hooks";
import { Minus, Plus } from "lucide-preact";
import {
  DEFAULT_CHARACTERS,
  type GameSettings,
  type Role,
  ROLE_DEFINITIONS,
} from "../types.ts";
import { eventsLostBy } from "../state/session.ts";
import type { GameStore } from "../state/store.ts";
import { toneStyle } from "./ui/Chip.tsx";
import { Modal } from "./ui/Modal.tsx";
import { t } from "../i18n.ts";

type Roles = GameSettings["roles"];

const MIN_PLAYERS = 5;
const MAX_GNOSIA = 6;

const PRESETS: ReadonlyArray<{
  readonly name: string;
  readonly note: string;
  readonly players: number;
  readonly roles: Roles;
}> = [
  {
    name: t("15人", "15 people", "15 personoj"),
    note: t(
      "グノーシア3・全部の役職",
      "3 Gnosia, all roles",
      "3 Gnosia, ĉiuj roloj",
    ),
    players: 15,
    roles: {
      gnosiaCount: 3,
      hasEngineer: true,
      hasDoctor: true,
      hasGuardianAngel: true,
      hasGuardDuty: true,
      hasACFollower: true,
      hasBug: true,
    },
  },
  {
    name: t("12人", "12 people", "12 personoj"),
    note: t("グノーシア2・バグなし", "2 Gnosia, no Bug", "2 Gnosia, sen Cimo"),
    players: 12,
    roles: {
      gnosiaCount: 2,
      hasEngineer: true,
      hasDoctor: true,
      hasGuardianAngel: true,
      hasGuardDuty: true,
      hasACFollower: true,
      hasBug: false,
    },
  },
  {
    name: t("8人", "8 people", "8 personoj"),
    note: t(
      "グノーシア2・エンジニア・守護天使",
      "2 Gnosia, Engineer, Guardian Angel",
      "2 Gnosia, Inĝeniero, Gardanĝelo",
    ),
    players: 8,
    roles: {
      gnosiaCount: 2,
      hasEngineer: true,
      hasDoctor: false,
      hasGuardianAngel: true,
      hasGuardDuty: false,
      hasACFollower: false,
      hasBug: false,
    },
  },
];

const OPTIONAL_ROLES: ReadonlyArray<{
  readonly role: Role;
  readonly key: Exclude<keyof Roles, "gnosiaCount">;
  readonly count: number;
}> = [
  { role: "ENGINEER", key: "hasEngineer", count: 1 },
  { role: "DOCTOR", key: "hasDoctor", count: 1 },
  { role: "GUARDIAN_ANGEL", key: "hasGuardianAngel", count: 1 },
  { role: "GUARD_DUTY", key: "hasGuardDuty", count: 2 },
  { role: "AC_FOLLOWER", key: "hasACFollower", count: 1 },
  { role: "BUG", key: "hasBug", count: 1 },
];

type GameSetupModalProps = {
  readonly open: boolean;
  readonly store: GameStore;
  readonly onClose: () => void;
  readonly onSave: (settings: GameSettings) => void;
};

/** 参加者と役職を決める窓 */
export function GameSetupModal(props: GameSetupModalProps) {
  // 開くたびに、いまの設定から始める
  return props.open
    ? <GameSetup {...props} />
    : <Modal open={false} onClose={props.onClose} title="">{null}</Modal>;
}

function GameSetup({ store, onClose, onSave }: GameSetupModalProps) {
  const [roles, setRoles] = useState(store.settings.roles);
  const [allowHiddenRoles, setAllowHiddenRoles] = useState(
    store.settings.allowHiddenRoles,
  );
  const [ids, setIds] = useState<ReadonlySet<string>>(
    new Set(store.settings.players.map((p) => p.id)),
  );

  const specialCount = roles.gnosiaCount +
    OPTIONAL_ROLES.reduce(
      (sum, { key, count }) => sum + (roles[key] ? count : 0),
      0,
    );
  const crewCount = ids.size - specialCount;
  const lostCount = eventsLostBy(store.events, ids).length;
  const problem = crewCount < 0
    ? t(
      `役職が${-crewCount}人分多すぎます。参加者を増やすか、役職を減らしてください。`,
      `There are too many roles, by ${-crewCount}. Add participants or remove roles.`,
      `Estas tro da roloj, je ${-crewCount}. Aldonu partoprenantojn aŭ forigu rolojn.`,
    )
    : ids.size < MIN_PLAYERS
    ? t(
      `参加者は${MIN_PLAYERS}人以上にしてください。`,
      `Choose at least ${MIN_PLAYERS} participants.`,
      `Elektu almenaŭ ${MIN_PLAYERS} partoprenantojn.`,
    )
    : undefined;

  const setGnosia = (gnosiaCount: number) =>
    setRoles({ ...roles, gnosiaCount });
  const toggle = (id: string) => {
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    setIds(next);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("ゲーム設定", "Game settings", "Agordoj de la ludo")}
      footer={
        <>
          <p
            className={problem ? "setup-problem" : "setup-count"}
            role="status"
          >
            {problem ??
              t(
                `参加者 ${ids.size}人 = 役職 ${specialCount}人 + 乗員 ${crewCount}人`,
                `${ids.size} participants = ${specialCount} with roles + ${crewCount} Crew Members`,
                `${ids.size} partoprenantoj = ${specialCount} kun roloj + ${crewCount} Ŝipanoj`,
              )}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={problem !== undefined}
            onClick={() =>
              onSave({
                players: DEFAULT_CHARACTERS.filter((c) => ids.has(c.id)).map((
                  { id, name },
                ) => ({ id, name })),
                roles,
                allowHiddenRoles,
              })}
          >
            {t("決定", "OK", "Bone")}
          </button>
        </>
      }
    >
      <h3 className="section-title">
        {t("よくある組み合わせ", "Common setups", "Oftaj kombinoj")}
      </h3>
      <div className="presets">
        {PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            className="btn"
            onClick={() => {
              setRoles(preset.roles);
              setIds(
                new Set(
                  DEFAULT_CHARACTERS.slice(0, preset.players).map((c) => c.id),
                ),
              );
            }}
          >
            <b>{preset.name}</b>
            <small>{preset.note}</small>
          </button>
        ))}
      </div>

      <h3 className="section-title">{t("役職", "Roles", "Roloj")}</h3>
      <div className="stepper" style={toneStyle("GNOSIA")}>
        <span>{ROLE_DEFINITIONS.GNOSIA.name}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label={t(
            "グノーシアを1人減らす",
            "One Gnosia fewer",
            "Unu Gnosia malpli",
          )}
          disabled={roles.gnosiaCount <= 1}
          onClick={() => setGnosia(roles.gnosiaCount - 1)}
        >
          <Minus size={18} />
        </button>
        <output>
          {t(
            `${roles.gnosiaCount}人`,
            `${roles.gnosiaCount}`,
            `${roles.gnosiaCount}`,
          )}
        </output>
        <button
          type="button"
          className="icon-btn"
          aria-label={t(
            "グノーシアを1人増やす",
            "One Gnosia more",
            "Unu Gnosia pli",
          )}
          disabled={roles.gnosiaCount >= MAX_GNOSIA}
          onClick={() => setGnosia(roles.gnosiaCount + 1)}
        >
          <Plus size={18} />
        </button>
      </div>
      <div className="toggles">
        {OPTIONAL_ROLES.map(({ role, key, count }) => (
          <button
            key={role}
            type="button"
            className="toggle"
            style={toneStyle(role)}
            aria-pressed={roles[key]}
            title={ROLE_DEFINITIONS[role].description}
            onClick={() => setRoles({ ...roles, [key]: !roles[key] })}
          >
            {ROLE_DEFINITIONS[role].name}
            {count > 1 && (
              <small>
                {t(`${count}人`, `${count} people`, `${count} personoj`)}
              </small>
            )}
          </button>
        ))}
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={allowHiddenRoles}
          onChange={(e) => setAllowHiddenRoles(e.currentTarget.checked)}
        />
        <span>
          {t(
            "本物のエンジニアやドクターが、名乗り出ないこともある",
            "The real Engineer or Doctor may stay silent",
            "La vera Inĝeniero aŭ Doktoro povas ne deklari sin",
          )}
          <small>
            {t(
              "外しておくと、だれかが名乗り出たら、その中に本物がいると考えます。",
              "When unchecked, once anyone claims the role, one of the claims is taken to be real.",
              "Se ne elektita, tuj kiam iu deklaras la rolon, oni supozas, ke unu el la deklaroj estas vera.",
            )}
          </small>
        </span>
      </label>

      <h3 className="section-title">
        {t("参加者", "Participants", "Partoprenantoj")}{" "}
        <small>{t(`${ids.size}人`, `${ids.size}`, `${ids.size}`)}</small>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => setIds(new Set(DEFAULT_CHARACTERS.map((c) => c.id)))}
        >
          {t("全員", "Everyone", "Ĉiuj")}
        </button>
      </h3>
      <div className="toggles">
        {DEFAULT_CHARACTERS.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            className="toggle"
            aria-pressed={ids.has(id)}
            onClick={() => toggle(id)}
          >
            {name}
          </button>
        ))}
      </div>
      {lostCount > 0 && (
        <p className="note note-warning">
          {t(
            `外した人が出てくる記録が${lostCount}件あります。決定すると、その記録も消えます (元に戻せます)。`,
            `Entries involving the people you removed: ${lostCount}. They will be deleted too when you press OK (you can undo this).`,
            `Registraĵoj pri la forigitaj personoj: ${lostCount}. Ankaŭ ili estos forigitaj, kiam vi premos Bone (vi povas malfari tion).`,
          )}
        </p>
      )}
    </Modal>
  );
}
