import { useState } from "preact/hooks";
import { Check, Copy, Download } from "lucide-preact";
import { SAMPLE_SESSIONS } from "../data/sampleSessions.ts";
import type { GameStore } from "../state/store.ts";
import { Modal } from "./ui/Modal.tsx";
import { t } from "../i18n.ts";

export type SaveLoadTab = "save" | "load" | "sample";

const TABS: ReadonlyArray<
  { readonly id: SaveLoadTab; readonly label: string }
> = [
  { id: "save", label: t("保存", "Save", "Konservi") },
  { id: "load", label: t("読み込み", "Load", "Ŝargi") },
  { id: "sample", label: t("サンプル", "Samples", "Ekzemploj") },
];

type SaveLoadModalProps = {
  readonly store: GameStore;
  /** 開いているタブ。閉じているときは undefined */
  readonly tab: SaveLoadTab | undefined;
  readonly onChangeTab: (tab: SaveLoadTab) => void;
  readonly onClose: () => void;
  /** 読めたときに呼ぶ */
  readonly onLoaded: (message: string) => void;
};

/** ファイルへの保存と読み込み、サンプルの窓 */
export function SaveLoadModal(
  { store, tab, onChangeTab, onClose, onLoaded }: SaveLoadModalProps,
) {
  return (
    <Modal
      open={tab !== undefined}
      onClose={onClose}
      title={t("保存と読み込み", "Save and load", "Konservi kaj ŝargi")}
    >
      <div
        className="segmented segmented-wide"
        role="group"
        aria-label={t("すること", "What to do", "Kion fari")}
      >
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => onChangeTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "save" && <Save store={store} />}
      {tab === "load" && <Load store={store} onLoaded={onLoaded} />}
      {tab === "sample" && <Samples store={store} onLoaded={onLoaded} />}
    </Modal>
  );
}

function Save({ store }: { readonly store: GameStore }) {
  const [copyResult, setCopyResult] = useState<"copied" | "failed" | undefined>(
    undefined,
  );
  const [json] = useState(() => JSON.stringify(store.exportSession(), null, 2));

  const download = () => {
    const url = URL.createObjectURL(
      new Blob([json], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `gnosia-session-${new Date().toLocaleDateString("sv")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const copy = () =>
    navigator.clipboard.writeText(json).then(
      () => setCopyResult("copied"),
      () => setCopyResult("failed"),
    );

  return (
    <>
      <p className="form-lead">
        {t(
          "入力した内容は、このブラウザに自動で保存されています。ほかの端末で続けるときや、ゲームごとに残しておくときに使ってください。",
          "What you enter is saved automatically in this browser. Use this to continue on another device, or to keep a copy of each game.",
          "Tio, kion vi enigas, estas aŭtomate konservata en ĉi tiu retumilo. Uzu ĉi tion por daŭrigi per alia aparato aŭ por konservi ĉiun ludon aparte.",
        )}
      </p>
      <div className="button-row">
        <button type="button" className="btn btn-primary" onClick={download}>
          <Download size={16} />
          {t("ファイルに保存", "Save to a file", "Konservi en dosiero")}
        </button>
        <button type="button" className="btn" onClick={copy}>
          {copyResult === "copied" ? <Check size={16} /> : <Copy size={16} />}
          {copyResult === "copied"
            ? t("コピーしました", "Copied", "Kopiita")
            : t("文字でコピー", "Copy as text", "Kopii kiel tekston")}
        </button>
      </div>
      {copyResult === "failed" && (
        <p className="note note-warning" role="alert">
          {t(
            "コピーできませんでした。下の文字を選んでコピーしてください。",
            "Could not copy. Select the text below and copy it.",
            "Ne eblis kopii. Elektu la suban tekston kaj kopiu ĝin.",
          )}
        </p>
      )}
      <label className="field field-block">
        <span>
          {t("保存する中身", "Contents to save", "Konservota enhavo")}
        </span>
        <textarea readOnly rows={8} value={json} />
      </label>
    </>
  );
}

type LoadProps = Pick<SaveLoadModalProps, "store" | "onLoaded">;

function Load({ store, onLoaded }: LoadProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const load = (json: string) => {
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      setError(
        t(
          "読み取れませんでした。保存した中身が、全部入っているか確かめてください。",
          "Could not read it. Check that the saved contents are complete.",
          "Ne eblis legi ĝin. Kontrolu, ĉu la konservita enhavo estas kompleta.",
        ),
      );
      return;
    }
    const problem = store.importSession(data);
    if (problem) setError(problem);
    else onLoaded(t("読み込みました", "Loaded", "Ŝargis"));
  };

  return (
    <>
      {error && <p className="note note-warning" role="alert">{error}</p>}
      <label className="field field-block">
        <span>{t("保存したファイル", "Saved file", "Konservita dosiero")}</span>
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            void e.currentTarget.files?.[0]?.text().then(load);
          }}
        />
      </label>
      <label className="field field-block">
        <span>{t("コピーした文字", "Copied text", "Kopiita teksto")}</span>
        <textarea
          rows={6}
          placeholder={t("ここに貼り付ける", "Paste it here", "Algluu ĉi tie")}
          value={text}
          onInput={(e) => setText(e.currentTarget.value)}
        />
      </label>
      <div className="form-foot">
        <button
          type="button"
          className="btn btn-primary"
          disabled={text.trim() === ""}
          onClick={() => load(text)}
        >
          {t("読み込む", "Load", "Ŝargi")}
        </button>
      </div>
    </>
  );
}

function Samples({ store, onLoaded }: LoadProps) {
  return (
    <>
      <p className="form-lead">
        {t(
          "実際に遊んだゲームや、推理の例です。いまの内容と入れ替わりますが、元に戻せます。",
          "Games that were actually played, and examples of reasoning. They replace the current contents, but you can undo that.",
          "Vere luditaj ludoj kaj ekzemploj de rezonado. Ili anstataŭas la nunan enhavon, sed vi povas malfari tion.",
        )}
      </p>
      <ul className="samples">
        {SAMPLE_SESSIONS.map((sample) => (
          <li key={sample.id}>
            <div>
              <small>
                {sample.badge}
                {t("・", " · ", " · ")}
                {t(
                  `${sample.data.events.length}件`,
                  `${sample.data.events.length} entries`,
                  `${sample.data.events.length} registraĵoj`,
                )}
              </small>
              <h3>{sample.title}</h3>
              <p>{sample.description}</p>
              {sample.source && (
                <p>
                  {t("元の動画:", "Original video:", "Originala filmeto:")}{" "}
                  <a
                    href={sample.source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {sample.source.title}
                  </a>
                </p>
              )}
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => {
                store.importSession(sample.data);
                onLoaded(
                  t(
                    "サンプルを読み込みました",
                    "Loaded the sample",
                    "Ŝargis la ekzemplon",
                  ),
                );
              }}
            >
              {t("開く", "Open", "Malfermi")}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
