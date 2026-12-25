import { useMemo } from "preact/hooks";
import { AlertOctagon } from "lucide-preact";
import type { GameStore } from "../state/store.ts";
import { findBreakingIndex } from "../state/summary.ts";
import { EventDescription } from "./timeline/EventDescription.tsx";
import { t } from "../i18n.ts";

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
                {t(
                  `${index + 1}件目の記録で、成り立つ配役がなくなりました`,
                  `Entry ${index + 1} left no possible role assignment`,
                  `Post la registraĵo ${
                    index + 1
                  } ne plu eblas disdono de roloj`,
                )}
              </strong>
              <p>
                <EventDescription event={event} players={settings.players} />
              </p>
            </>
          )
          : (
            <strong>
              {t(
                "いまの設定と視点では、成り立つ配役がありません",
                "No role assignment is possible with these settings and point of view",
                "Neniu disdono de roloj eblas kun ĉi tiuj agordoj kaj vidpunkto",
              )}
            </strong>
          )}
        <p>
          <small>
            {solverResult.contradictionReason ??
              t(
                "この記録か、それより前の記録、視点の役職のどれかに間違いがあります。",
                "There is a mistake in this entry, an earlier entry, or the role of the point of view.",
                "Estas eraro en ĉi tiu registraĵo, en pli frua, aŭ en la rolo de la vidpunkto.",
              )}
          </small>
        </p>
      </div>
      {event && (
        <button
          type="button"
          className="btn btn-small"
          onClick={() => onShowEvent(event.id)}
        >
          {t("記録を見る", "See the entry", "Vidi la registraĵon")}
        </button>
      )}
    </section>
  );
}
