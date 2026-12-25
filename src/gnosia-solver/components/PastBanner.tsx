import { ChevronLeft, ChevronRight, History } from "lucide-preact";
import type { GameStore } from "../state/store.ts";
import { EventDescription } from "./timeline/EventDescription.tsx";
import { t } from "../i18n.ts";

/** 前の時点の推理を見ているときの案内。1 件ずつ前後に動かせる */
export function PastBanner({ store }: { readonly store: GameStore }) {
  const { inspectedIndex, events, settings, inspect } = store;
  if (inspectedIndex === null) return null;
  const event = events[inspectedIndex];
  return (
    <section
      className="past"
      aria-label={t(
        "前の時点の推理",
        "Reasoning at an earlier moment",
        "Rezonado en pli frua momento",
      )}
    >
      <History size={18} aria-hidden="true" />
      <p aria-live="polite">
        {event
          ? (
            <>
              <strong>
                {t(
                  `${inspectedIndex + 1}件目までの推理`,
                  `Reasoning up to entry ${inspectedIndex + 1}`,
                  `Rezonado ĝis la registraĵo ${inspectedIndex + 1}`,
                )}
              </strong>
              <EventDescription event={event} players={settings.players} />
            </>
          )
          : (
            <strong>
              {t(
                "何も記録していないとき",
                "Before anything was recorded",
                "Antaŭ ĉia registro",
              )}
            </strong>
          )}
      </p>
      <button
        type="button"
        className="btn btn-small"
        disabled={inspectedIndex < 0}
        onClick={() => inspect(inspectedIndex - 1)}
      >
        <ChevronLeft size={15} />
        {t("前", "Previous", "Antaŭa")}
      </button>
      <button
        type="button"
        className="btn btn-small"
        onClick={() => inspect(inspectedIndex + 1)}
      >
        {t("次", "Next", "Sekva")}
        <ChevronRight size={15} />
      </button>
      <button
        type="button"
        className="btn btn-small btn-primary"
        onClick={() => inspect(null)}
      >
        {t("いまに戻る", "Back to now", "Reen al nun")}
      </button>
    </section>
  );
}
