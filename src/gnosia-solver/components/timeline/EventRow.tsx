import { useEffect, useRef } from "preact/hooks";
import {
  ArrowDown,
  ArrowUp,
  Ellipsis,
  History,
  Pencil,
  Trash2,
} from "lucide-preact";
import type { Tone } from "../../state/actions.ts";
import type { GameEvent } from "../../types.ts";
import { toneStyle } from "../ui/Chip.tsx";
import { EventDescription } from "./EventDescription.tsx";
import { t } from "../../i18n.ts";

function toneOf(event: GameEvent): Tone {
  switch (event.type) {
    case "CO":
      return event.claimedRole;
    case "INVESTIGATION":
      return "ENGINEER";
    case "DOCTOR_REPORT":
      return "DOCTOR";
    case "DEFINITE_LIE":
      return "LIE";
    case "VOTE":
      return "VOTE";
    case "GNOSIA_ATTACK":
      return "GNOSIA";
    case "GUARDIAN_GUARD":
      return "GUARDIAN_ANGEL";
    default:
      return "NIGHT";
  }
}

type EventRowProps = {
  readonly event: GameEvent;
  readonly index: number;
  readonly count: number;
  readonly players: ReadonlyArray<
    { readonly id: string; readonly name: string }
  >;
  readonly isOpen: boolean;
  /** 前の時点を見ているときの、まだ起きていないこと */
  readonly isFuture: boolean;
  readonly isInspected: boolean;
  readonly onToggle: () => void;
  readonly onEdit: () => void;
  readonly onRemove: () => void;
  readonly onMove: (from: number, to: number) => void;
  readonly onInspect: () => void;
};

/** 記録の 1 行。押すと、直すためのボタンが出る */
export function EventRow({
  event,
  index,
  count,
  players,
  isOpen,
  isFuture,
  isInspected,
  onToggle,
  onEdit,
  onRemove,
  onMove,
  onInspect,
}: EventRowProps) {
  const isLast = index === count - 1;

  // 開いたときに出るボタンが、一覧の端に隠れないようにする
  const rowRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (isOpen || isInspected) {
      rowRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, isInspected]);

  return (
    <li
      ref={rowRef}
      className={`event ${isOpen ? "is-open" : ""} ${
        isFuture ? "is-future" : ""
      } ${isInspected ? "is-inspected" : ""}`}
      style={toneStyle(toneOf(event))}
      draggable
      onDragStart={(e) => e.dataTransfer?.setData("text/plain", String(index))}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const from = Number.parseInt(
          e.dataTransfer?.getData("text/plain") ?? "",
        );
        if (!Number.isNaN(from) && from !== index) onMove(from, index);
      }}
    >
      <button
        type="button"
        className="event-main"
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <span className="event-no">{index + 1}</span>
        <EventDescription event={event} players={players} />
        <Ellipsis size={16} aria-hidden="true" />
      </button>
      {isOpen && (
        <div className="event-tools">
          {event.type !== "DAY_CHANGE" && (
            <button type="button" onClick={onEdit}>
              <Pencil size={14} />
              {t("直す", "Edit", "Ŝanĝi")}
            </button>
          )}
          {!isLast && (
            <button type="button" onClick={onInspect}>
              <History size={14} />
              {t(
                "このときの推理",
                "Reasoning at this point",
                "Rezonado ĉi-momente",
              )}
            </button>
          )}
          <button type="button" className="is-danger" onClick={onRemove}>
            <Trash2 size={14} />
            {t("消す", "Delete", "Forigi")}
          </button>
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(index, index - 1)}
            aria-label={t(
              "1つ前へ動かす",
              "Move one earlier",
              "Movi unu antaŭen",
            )}
            title={t("1つ前へ動かす", "Move one earlier", "Movi unu antaŭen")}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            disabled={isLast}
            onClick={() => onMove(index, index + 1)}
            aria-label={t(
              "1つ後ろへ動かす",
              "Move one later",
              "Movi unu malantaŭen",
            )}
            title={t(
              "1つ後ろへ動かす",
              "Move one later",
              "Movi unu malantaŭen",
            )}
          >
            <ArrowDown size={14} />
          </button>
        </div>
      )}
    </li>
  );
}
