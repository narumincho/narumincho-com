import { useState } from "preact/hooks";
import { Check, Copy, Download } from "lucide-preact";
import { SAMPLE_SESSIONS } from "../data/sampleSessions.ts";
import type { GameStore } from "../state/store.ts";
import { Modal } from "./ui/Modal.tsx";

export type SaveLoadTab = "save" | "load" | "sample";

const TABS: ReadonlyArray<
  { readonly id: SaveLoadTab; readonly label: string }
> = [
  { id: "save", label: "保存" },
  { id: "load", label: "読み込み" },
  { id: "sample", label: "サンプル" },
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
      title="保存と読み込み"
    >
      <div
        className="segmented segmented-wide"
        role="group"
        aria-label="すること"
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
        入力した内容は、このブラウザに自動で保存されています。ほかの端末で続けるときや、ゲームごとに残しておくときに使ってください。
      </p>
      <div className="button-row">
        <button type="button" className="btn btn-primary" onClick={download}>
          <Download size={16} />
          ファイルに保存
        </button>
        <button type="button" className="btn" onClick={copy}>
          {copyResult === "copied" ? <Check size={16} /> : <Copy size={16} />}
          {copyResult === "copied" ? "コピーしました" : "文字でコピー"}
        </button>
      </div>
      {copyResult === "failed" && (
        <p className="note note-warning" role="alert">
          コピーできませんでした。下の文字を選んでコピーしてください。
        </p>
      )}
      <label className="field field-block">
        <span>保存する中身</span>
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
        "読み取れませんでした。保存した中身が、全部入っているか確かめてください。",
      );
      return;
    }
    const problem = store.importSession(data);
    if (problem) setError(problem);
    else onLoaded("読み込みました");
  };

  return (
    <>
      {error && <p className="note note-warning" role="alert">{error}</p>}
      <label className="field field-block">
        <span>保存したファイル</span>
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            void e.currentTarget.files?.[0]?.text().then(load);
          }}
        />
      </label>
      <label className="field field-block">
        <span>コピーした文字</span>
        <textarea
          rows={6}
          placeholder="ここに貼り付ける"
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
          読み込む
        </button>
      </div>
    </>
  );
}

function Samples({ store, onLoaded }: LoadProps) {
  return (
    <>
      <p className="form-lead">
        実際に遊んだゲームや、推理の例です。いまの内容と入れ替わりますが、元に戻せます。
      </p>
      <ul className="samples">
        {SAMPLE_SESSIONS.map((sample) => (
          <li key={sample.id}>
            <div>
              <small>
                {sample.badge}・{sample.data.events.length}件
              </small>
              <h3>{sample.title}</h3>
              <p>{sample.description}</p>
              {sample.source && (
                <p>
                  元の動画:{" "}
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
                onLoaded("サンプルを読み込みました");
              }}
            >
              開く
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
