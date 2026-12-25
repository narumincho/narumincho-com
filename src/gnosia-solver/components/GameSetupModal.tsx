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
    name: "15人",
    note: "グノーシア3・全部の役職",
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
    name: "12人",
    note: "グノーシア2・バグなし",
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
    name: "8人",
    note: "グノーシア2・エンジニア・守護天使",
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
    ? `役職が${-crewCount}人分多すぎます。参加者を増やすか、役職を減らしてください。`
    : ids.size < MIN_PLAYERS
    ? `参加者は${MIN_PLAYERS}人以上にしてください。`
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
      title="ゲーム設定"
      footer={
        <>
          <p
            className={problem ? "setup-problem" : "setup-count"}
            role="status"
          >
            {problem ??
              `参加者 ${ids.size}人 = 役職 ${specialCount}人 + 乗員 ${crewCount}人`}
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
            決定
          </button>
        </>
      }
    >
      <h3 className="section-title">よくある組み合わせ</h3>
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

      <h3 className="section-title">役職</h3>
      <div className="stepper" style={toneStyle("GNOSIA")}>
        <span>グノーシア</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="グノーシアを1人減らす"
          disabled={roles.gnosiaCount <= 1}
          onClick={() => setGnosia(roles.gnosiaCount - 1)}
        >
          <Minus size={18} />
        </button>
        <output>{roles.gnosiaCount}人</output>
        <button
          type="button"
          className="icon-btn"
          aria-label="グノーシアを1人増やす"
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
            {count > 1 && <small>{count}人</small>}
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
          本物のエンジニアやドクターが、名乗り出ないこともある
          <small>
            外しておくと、だれかが名乗り出たら、その中に本物がいると考えます。
          </small>
        </span>
      </label>

      <h3 className="section-title">
        参加者 <small>{ids.size}人</small>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => setIds(new Set(DEFAULT_CHARACTERS.map((c) => c.id)))}
        >
          全員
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
          外した人が出てくる記録が{lostCount}件あります。決定すると、その記録も消えます
          (元に戻せます)。
        </p>
      )}
    </Modal>
  );
}
