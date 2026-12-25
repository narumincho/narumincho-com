import { useMemo } from "preact/hooks";
import { AlertOctagon } from "lucide-preact";
import type { GameStore } from "../state/store.ts";
import { findBreakingIndex } from "../state/summary.ts";
import { EventDescription } from "./timeline/EventDescription.tsx";

/** 成り立つ配役がないときの知らせ。どの記録からおかしくなったかを示す */
export function BrokenNotice({ store, onShowEvent }: {
  readonly store: GameStore;
  readonly onShowEvent: (eventId: string) => void;
}) {
  const { settings, effectiveEvents, solverOptions, solverResult } = store;
  const index = useMemo(
    () => findBreakingIndex(settings, effectiveEvents, solverOptions),
    [settings, effectiveEvents, solverOptions],
  );
  const event = effectiveEvents[index];
  return (
    <section className="summary summary-broken" role="alert">
      <AlertOctagon size={22} aria-hidden="true" />
      <div>
        {event
          ? (
            <>
              <strong>
                {index + 1}件目の記録で、成り立つ配役がなくなりました
              </strong>
              <p>
                <EventDescription event={event} players={settings.players} />
              </p>
            </>
          )
          : <strong>いまの設定と視点では、成り立つ配役がありません</strong>}
        <p>
          <small>
            {solverResult.contradictionReason ??
              "この記録か、それより前の記録、視点の役職のどれかに間違いがあります。"}
          </small>
        </p>
      </div>
      {event && (
        <button
          type="button"
          className="btn btn-small"
          onClick={() => onShowEvent(event.id)}
        >
          記録を見る
        </button>
      )}
    </section>
  );
}
