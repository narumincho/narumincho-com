import { useEffect, useRef } from "preact/hooks";
import { RotateCcw } from "lucide-preact";
import type { GameEvent } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import { EventRow } from "./timeline/EventRow.tsx";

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
          記録<small>{events.length}件・{currentDay}日目</small>
        </h2>
        <button
          type="button"
          className="btn btn-small"
          onClick={onReset}
          disabled={events.length === 0}
          title="記録と視点を消して、同じ設定で次のゲームを始める"
        >
          <RotateCcw size={14} />
          リセット
        </button>
      </header>

      <div className="timeline-list" ref={listRef}>
        {events.length === 0
          ? (
            <div className="guide">
              <ol>
                <li>
                  <button type="button" onClick={onOpenSetup}>
                    ゲーム設定
                  </button>
                  で、参加者と役職をゲームに合わせる
                </li>
                <li>
                  名乗り出・投票・夜の消滅などを、起きた順に記録する。人を押しても記録できる
                </li>
                <li>
                  「視点」で主人公を選び、自分の役職を入れると、自分だけが知っていることも使って推理する
                </li>
              </ol>
              <button type="button" className="btn" onClick={onOpenSamples}>
                サンプルで試す
              </button>
            </div>
          )
          : [...days].map(([day, items]) => (
            <section key={day} className="day">
              <h3 id={`day-${day}`}>{day}日目</h3>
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
