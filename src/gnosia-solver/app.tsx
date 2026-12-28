import { useEffect, useState } from "preact/hooks";
import { Lightbulb, ListOrdered, Plus, Users } from "lucide-preact";
import {
  addActionsOf,
  type AddOptions,
  pendingReports,
  phaseOf,
  recommendedKeys,
} from "./state/actions.ts";
import { useGameStore } from "./state/store.ts";
import { useView } from "./state/view.ts";
import type { NewGameEvent } from "./types.ts";
import { AddEventModal, type FormTarget } from "./components/AddEventModal.tsx";
import { AdviceModal } from "./components/AdviceModal.tsx";
import { EventTimeline } from "./components/EventTimeline.tsx";
import {
  ExplanationModal,
  type ExplanationTarget,
} from "./components/ExplanationModal.tsx";
import { GameSetupModal } from "./components/GameSetupModal.tsx";
import { Header } from "./components/Header.tsx";
import { PastBanner } from "./components/PastBanner.tsx";
import { PerspectiveBar } from "./components/PerspectiveBar.tsx";
import { PlayerBoard } from "./components/PlayerBoard.tsx";
import { PlayerSheet } from "./components/PlayerSheet.tsx";
import {
  SaveLoadModal,
  type SaveLoadTab,
} from "./components/SaveLoadModal.tsx";
import { SummaryBar } from "./components/SummaryBar.tsx";
import {
  addContextOf,
  AllInputs,
  NextInputs,
} from "./components/timeline/NextInputs.tsx";
import { toneStyle } from "./components/ui/Chip.tsx";
import { Modal } from "./components/ui/Modal.tsx";
import { Toast, type ToastMessage } from "./components/ui/Toast.tsx";
import { WorldListModal } from "./components/WorldListModal.tsx";
import { t } from "./i18n.ts";

/** 狭い画面で見せるほう。広い画面では両方を並べる */
type Pane = "players" | "timeline";

export function App() {
  const store = useGameStore();
  const viewStore = useView();
  const [pane, setPane] = useState<Pane>("players");
  const [openEventId, setOpenEventId] = useState<string | undefined>();
  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [isAdviceOpen, setIsAdviceOpen] = useState(false);
  const [isWorldsOpen, setIsWorldsOpen] = useState(false);
  const [isAllInputsOpen, setIsAllInputsOpen] = useState(false);
  const [saveLoadTab, setSaveLoadTab] = useState<SaveLoadTab | undefined>();
  const [sheetPlayerId, setSheetPlayerId] = useState<string | undefined>();
  const [explanation, setExplanation] = useState<
    ExplanationTarget | undefined
  >();
  const [form, setForm] = useState<FormTarget | undefined>();
  const [toast, setToast] = useState<ToastMessage | undefined>();

  const notify = (text: string) => setToast({ text, canUndo: true });

  const record = (event: NewGameEvent, message: string) => {
    store.addEvent(event);
    setSheetPlayerId(undefined);
    setForm(undefined);
    notify(message);
  };
  const openForm = (options: AddOptions) => {
    setSheetPlayerId(undefined);
    setIsAllInputsOpen(false);
    setForm({ kind: "add", options });
  };
  const showPlayers = () => {
    setPane("players");
    // 記録の下のほうを見ていたときは、参加者の先頭まで戻る
    requestAnimationFrame(() => {
      const board = document.querySelector(".board");
      if (board && board.getBoundingClientRect().top < 0) {
        board.scrollIntoView();
      }
    });
  };
  const showTimeline = () => {
    setPane("timeline");
    // 表示されてから、いちばん新しい記録までスクロールする
    requestAnimationFrame(() =>
      document.querySelector(".day:last-child .event:last-child")
        ?.scrollIntoView({ block: "center" })
    );
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      // 文字の入力中は、その欄の元に戻すを使う
      const target = e.target;
      if (
        target instanceof HTMLTextAreaElement ||
        document.querySelector("dialog[open]")
      ) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) store.undo();
      else if (key === "y" || key === "z") store.redo();
      else return;
      e.preventDefault();
      setToast(undefined);
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, []);

  // 狭い画面の下に出す、いちばんありそうな次の記録
  const context = addContextOf(store);
  const pending = pendingReports(context);
  const reporter = pending.engineers[0] ?? pending.doctors[0];
  const firstKey = recommendedKeys(phaseOf(store.events), store.session.myRole)
    .find((key) =>
      addActionsOf(context).some((a) => a.key === key && !a.disabledReason)
    );
  const next = reporter
    ? {
      label: pending.engineers[0]
        ? t(
          `${reporter.name}の調査`,
          `${reporter.name}’s investigation`,
          `Esploro de ${reporter.name}`,
        )
        : t(
          `${reporter.name}の診察`,
          `${reporter.name}’s examination`,
          `Ekzameno de ${reporter.name}`,
        ),
      tone: pending.engineers[0] ? "ENGINEER" as const : "DOCTOR" as const,
      options: {
        type: pending.engineers[0]
          ? "INVESTIGATION" as const
          : "DOCTOR_REPORT" as const,
        playerId: reporter.id,
      },
    }
    : addActionsOf(context).find((a) => a.key === firstKey);

  return (
    <div className="app">
      <Header
        store={store}
        viewStore={viewStore}
        onOpenSetup={() => setIsSetupOpen(true)}
        onOpenWorlds={() => setIsWorldsOpen(true)}
        onOpenSaveLoad={() => setSaveLoadTab("save")}
      />
      <div className="overview">
        <PerspectiveBar store={store} />
        <button
          type="button"
          className="btn btn-small btn-advice"
          onClick={() => setIsAdviceOpen(true)}
        >
          <Lightbulb size={16} />
          {t("有利な行動", "Best moves", "Avantaĝaj agoj")}
        </button>
        <SummaryBar
          store={store}
          onOpen={setSheetPlayerId}
          onShowEvent={(eventId) => {
            setPane("timeline");
            setOpenEventId(eventId);
          }}
        />
      </div>
      <PastBanner store={store} />

      <nav
        className="panes"
        aria-label={t("表示の切り替え", "Switch the view", "Ŝanĝi la vidon")}
      >
        <button
          type="button"
          aria-pressed={pane === "players"}
          onClick={showPlayers}
        >
          <Users size={16} />
          {t("参加者", "Participants", "Partoprenantoj")}
        </button>
        <button
          type="button"
          aria-pressed={pane === "timeline"}
          onClick={showTimeline}
        >
          <ListOrdered size={16} />
          {t("記録", "Record", "Registro")}
          <small>{store.events.length}{t("件", "", "")}</small>
        </button>
      </nav>

      <div className="main" data-pane={pane}>
        <PlayerBoard
          store={store}
          viewStore={viewStore}
          onOpen={setSheetPlayerId}
          onExplain={(playerId, conclusion) =>
            setExplanation({ playerId, conclusion })}
        />
        <aside className="side">
          <EventTimeline
            store={store}
            openId={openEventId}
            onOpen={setOpenEventId}
            onInspect={(index) => {
              store.inspect(index);
              setToast(undefined);
              showPlayers();
            }}
            onEdit={(event) => setForm({ kind: "edit", event })}
            onRemove={(event) => {
              store.removeEvent(event.id);
              notify(
                t(
                  "記録を1件消しました",
                  "Deleted one entry",
                  "Forigis unu registraĵon",
                ),
              );
            }}
            onReset={() => {
              store.reset();
              setPane("players");
              notify(t("リセットしました", "Reset", "Rekomencis"));
            }}
            onOpenSetup={() => setIsSetupOpen(true)}
            onOpenSamples={() => setSaveLoadTab("sample")}
          />
          <NextInputs
            store={store}
            onRecord={record}
            onOpenForm={openForm}
            onOpenAll={() => setIsAllInputsOpen(true)}
          />
        </aside>
      </div>

      <div className="dock">
        {next && (
          <button
            type="button"
            className="action"
            style={toneStyle(next.tone)}
            onClick={() => openForm(next.options)}
          >
            {next.label}
          </button>
        )}
        <button
          type="button"
          className="action action-more"
          onClick={() => setIsAllInputsOpen(true)}
        >
          <Plus size={16} />
          {t("記録する", "Record", "Registri")}
        </button>
      </div>

      <PlayerSheet
        store={store}
        playerId={sheetPlayerId}
        onClose={() => setSheetPlayerId(undefined)}
        onRecord={record}
        onOpenForm={openForm}
        onExplain={(playerId, conclusion) => {
          setSheetPlayerId(undefined);
          setExplanation({ playerId, conclusion });
        }}
      />
      <Modal
        open={isAllInputsOpen}
        onClose={() => setIsAllInputsOpen(false)}
        title={t("記録する", "Record", "Registri")}
      >
        <AllInputs store={store} onOpenForm={openForm} />
      </Modal>
      <AddEventModal
        store={store}
        target={form}
        onClose={() => setForm(undefined)}
        onAdd={record}
        onUpdate={(event) => {
          store.updateEvent(event);
          setForm(undefined);
          notify(
            t("記録を直しました", "Changed the entry", "Ŝanĝis la registraĵon"),
          );
        }}
      />
      <GameSetupModal
        open={isSetupOpen}
        store={store}
        onClose={() => setIsSetupOpen(false)}
        onSave={(settings) => {
          store.changeSettings(settings);
          setIsSetupOpen(false);
          notify(
            t(
              "ゲーム設定を変えました",
              "Changed the game settings",
              "Ŝanĝis la agordojn de la ludo",
            ),
          );
        }}
      />
      <AdviceModal
        open={isAdviceOpen}
        store={store}
        onClose={() => setIsAdviceOpen(false)}
      />
      <WorldListModal
        open={isWorldsOpen}
        store={store}
        onClose={() => setIsWorldsOpen(false)}
      />
      <ExplanationModal
        target={explanation}
        store={store}
        onClose={() => setExplanation(undefined)}
      />
      <SaveLoadModal
        store={store}
        tab={saveLoadTab}
        onChangeTab={setSaveLoadTab}
        onClose={() => setSaveLoadTab(undefined)}
        onLoaded={(message) => {
          setSaveLoadTab(undefined);
          notify(message);
        }}
      />
      <Toast
        message={toast}
        onUndo={() => {
          store.undo();
          setToast(undefined);
        }}
        onClose={() => setToast(undefined)}
      />
    </div>
  );
}
