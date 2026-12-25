import { ChevronLeft, ChevronRight, History } from "lucide-preact";
import type { GameStore } from "../state/store.ts";
import { EventDescription } from "./timeline/EventDescription.tsx";

/** 前の時点の推理を見ているときの案内。1 件ずつ前後に動かせる */
export function PastBanner({ store }: { readonly store: GameStore }) {
  const { inspectedIndex, events, settings, inspect } = store;
  if (inspectedIndex === null) return null;
  const event = events[inspectedIndex];
  return (
    <section className="past" aria-label="前の時点の推理">
      <History size={18} aria-hidden="true" />
      <p aria-live="polite">
        {event
          ? (
            <>
              <strong>{inspectedIndex + 1}件目までの推理</strong>
              <EventDescription event={event} players={settings.players} />
            </>
          )
          : <strong>何も記録していないとき</strong>}
      </p>
      <button
        type="button"
        className="btn btn-small"
        disabled={inspectedIndex < 0}
        onClick={() => inspect(inspectedIndex - 1)}
      >
        <ChevronLeft size={15} />前
      </button>
      <button
        type="button"
        className="btn btn-small"
        onClick={() => inspect(inspectedIndex + 1)}
      >
        次<ChevronRight size={15} />
      </button>
      <button
        type="button"
        className="btn btn-small btn-primary"
        onClick={() => inspect(null)}
      >
        いまに戻る
      </button>
    </section>
  );
}
