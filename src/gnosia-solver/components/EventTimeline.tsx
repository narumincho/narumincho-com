import { useEffect, useRef } from "preact/hooks";
import { RotateCcw } from "lucide-preact";
import type { GameEvent } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import { dayLabel } from "../utils/labels.ts";
import { EventRow } from "./timeline/EventRow.tsx";
import { t } from "../i18n.ts";

type EventTimelineProps = {
  readonly store: GameStore;
  /** 直すためのボタンを出している記録 */
  readonly openId: string | undefined;
  readonly onOpen: (eventId: string | undefined) => void;
  /** その記録までの推理を見る */
  readonly onInspect: (index: number) => void;
  readonly onEdit: (event: GameEvent) => void;
  readonly onRemove: (event: GameEvent) => void;
  readonly onReset: () => void;
  readonly onOpenSetup: () => void;
  readonly onOpenSamples: () => void;
};

/** 起きたことの記録 */
export function EventTimeline({
  store,
  openId,
  onOpen,
  onInspect,
  onEdit,
  onRemove,
  onReset,
  onOpenSetup,
  onOpenSamples,
}: EventTimelineProps) {
  const { events, settings, inspectedIndex, currentDay } = store;

  // 記録が増えたら、最後が見えるようにする
  // (一覧の中がスクロールする広い画面でだけ動き、ページはスクロールしない)
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [events.length]);

  const days = Map.groupBy(
    events.map((event, index) => ({ event, index })),
    ({ event }) => event.day,
  );

  return (
    <div className="timeline">
      <header className="timeline-head">
        <h2>
          {t("記録", "Record", "Registro")}
          <small>
            {t(
              `${events.length}件・`,
              `${events.length} · `,
              `${events.length} · `,
            )}
            {dayLabel(currentDay)}
          </small>
        </h2>
        <button
          type="button"
          className="btn btn-small"
          onClick={onReset}
          disabled={events.length === 0}
          title={t(
            "記録と視点を消して、同じ設定で次のゲームを始める",
            "Clear the record and point of view, and start the next game with the same settings",
            "Forviŝi la registron kaj la vidpunkton, kaj komenci la sekvan ludon kun la samaj agordoj",
          )}
        >
          <RotateCcw size={14} />
          {t("リセット", "Reset", "Rekomenci")}
        </button>
      </header>

      <div className="timeline-list" ref={listRef}>
        {events.length === 0
          ? (
            <div className="guide">
              <ol>
                <li>
                  {t("", "In ", "En ")}
                  <button type="button" onClick={onOpenSetup}>
                    {t("ゲーム設定", "Game settings", "Agordoj de la ludo")}
                  </button>
                  {t(
                    "で、参加者と役職をゲームに合わせる",
                    ", match the participants and roles to your game",
                    ", agordu la partoprenantojn kaj rolojn laŭ via ludo",
                  )}
                </li>
                <li>
                  {t(
                    "名乗り出・投票・夜の消滅などを、起きた順に記録する。人を押しても記録できる",
                    "Record role claims, votes, disappearances in the night and so on, in the order they happened. You can also press a person to record",
                    "Registru deklarojn de roloj, voĉdonojn, noktajn malaperojn kaj tiel plu, laŭ la ordo, en kiu ili okazis. Vi povas registri ankaŭ premante personon",
                  )}
                </li>
                <li>
                  {t(
                    "「視点」で主人公を選び、自分の役職を入れると、自分だけが知っていることも使って推理する",
                    "Choose the protagonist under “Point of view” and enter your role, and the reasoning also uses what only you know",
                    "Elektu la ĉefrolulon ĉe “Vidpunkto” kaj enigu vian rolon, kaj la rezonado uzos ankaŭ tion, kion nur vi scias",
                  )}
                </li>
              </ol>
              <button type="button" className="btn" onClick={onOpenSamples}>
                {t("サンプルで試す", "Try a sample", "Provi ekzemplon")}
              </button>
            </div>
          )
          : [...days].map(([day, items]) => (
            <section key={day} className="day">
              <h3 id={`day-${day}`}>{dayLabel(day)}</h3>
              <ol>
                {items.map(({ event, index }) => (
                  <EventRow
                    key={event.id}
                    event={event}
                    index={index}
                    count={events.length}
                    players={settings.players}
                    isOpen={openId === event.id}
                    isFuture={inspectedIndex !== null && index > inspectedIndex}
                    isInspected={index === inspectedIndex}
                    onToggle={() =>
                      onOpen(openId === event.id ? undefined : event.id)}
                    onEdit={() => onEdit(event)}
                    onRemove={() => onRemove(event)}
                    onMove={store.moveEvent}
                    onInspect={() => onInspect(index)}
                  />
                ))}
              </ol>
            </section>
          ))}
      </div>
    </div>
  );
}
