import { ArrowDownUp, ImagePlus, Pencil } from "lucide-preact";
import { useId, useState } from "preact/hooks";
import { COLORS, type Picture } from "../color.ts";
import { LANG_INDEX, t } from "../i18n.ts";
import { type Maker, type Picked, type Sample, SAMPLES } from "../state.ts";
import { Editor } from "./Editor.tsx";
import { PictureCanvas } from "./PictureCanvas.tsx";

type PickerProps = {
  readonly title: string;
  readonly note: string;
  readonly picked: Picked | undefined;
  readonly picture: Picture | undefined;
  readonly onChoose: (file: File) => void;
  readonly onEdit: () => void;
};

const nameOf = ({ name, sample, source }: Picked): string =>
  sample
    ? t(`サンプル (${name})`, `Sample (${name})`, `Ekzemplo (${name})`)
    : source instanceof Uint8Array
    ? t(`${name} を編集したもの`, `${name}, edited`, `${name}, redaktita`)
    : name;

const PAINTS = COLORS.map(({ rgb, name }, value) => ({ value, rgb, name: name[LANG_INDEX] }));

function Picker({ title, note, picked, picture, onChoose, onEdit }: PickerProps) {
  const [over, setOver] = useState(false);
  const input = useId();
  return (
    // 中に button もあるので、押したときに開くのが input のほうだと決めておく
    <label
      htmlFor={input}
      className={over ? "picker picker-over" : "picker"}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const file = event.dataTransfer?.files[0];
        if (file) onChoose(file);
      }}
    >
      {picture ? <PictureCanvas picture={picture} label={`${title}: ${picked?.name ?? ""}`} /> : <span className="picture" />}
      <span className="picker-text">
        <b>{title}</b>
        <small>{note}</small>
        <span className="buttons">
          <span className="btn btn-small">
            <ImagePlus size={16} />
            {t("画像を選ぶ", "Choose", "Elekti")}
          </span>
          {/* label の中でも、button を押したときは、画像を選ぶ窓は開かない */}
          <button type="button" className="btn btn-small" disabled={!picture} onClick={onEdit}>
            <Pencil size={16} />
            {t("編集", "Edit", "Redakti")}
          </button>
        </span>
        <small className="file-name">{picked && nameOf(picked)}</small>
      </span>
      <input
        id={input}
        type="file"
        accept="image/*"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) onChoose(file);
          // 同じファイルを選び直しても、もう一度読み込む
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}

export function Pictures({ maker }: { readonly maker: Maker }) {
  const { images, pictures, choose, edit, swap, useSample, unsaved, openEditor, keepDraft, closeEditor } = maker;
  const editing = maker.editing?.slot === "mask" ? undefined : maker.editing?.slot;
  const names = {
    before: t("はじめに見える絵", "First picture", "Unua bildo"),
    after: t("落ちたあとの絵", "Picture after the fall", "Bildo post la falo"),
  };
  const editor = editing && { cells: pictures[editing], other: editing === "before" ? "after" as const : "before" as const };
  const under = editor && pictures[editor.other];
  /** 2 枚の絵もマスクも、そのサンプルのままか */
  const isUsed = (sample: Sample) => [images.before, images.after, images.mask].every((picked) => Object.values(sample.files).some(([, file]) => file === picked?.sample));
  return (
    <section className="panel">
      <h2>{t("2 枚の絵", "Two pictures", "Du bildoj")}</h2>
      <div className="field" role="group" aria-label={t("サンプル", "Samples", "Ekzemploj")}>
        <span>{t("サンプル", "Samples", "Ekzemploj")}</span>
        <span className="segmented">
          {SAMPLES.map((sample) => <button key={sample.name} type="button" aria-pressed={isUsed(sample)} onClick={() => useSample(sample)}>{sample.name}</button>)}
        </span>
      </div>
      <Picker
        title={names.before}
        note={t("空中のカーペットで描く", "Drawn with carpets in the air", "El tapiŝoj en la aero")}
        picked={images.before}
        picture={pictures.before}
        onChoose={(file) => void choose("before", file)}
        onEdit={() => openEditor("before")}
      />
      <button type="button" className="btn btn-swap" onClick={swap}>
        <ArrowDownUp size={16} />
        {t("入れ替える", "Swap", "Interŝanĝi")}
      </button>
      <Picker
        title={names.after}
        note={t("地面に落ちたコンクリートパウダーで描く", "Drawn with concrete powder on the ground", "El falinta betonpulvoro sur la grundo")}
        picked={images.after}
        picture={pictures.after}
        onChoose={(file) => void choose("after", file)}
        onEdit={() => openEditor("after")}
      />
      <p className="note">
        {t(
          "画像は 128×128 マス・16 色に変えます。絵・マスク・設定は、このブラウザに自動で保存します。この端末の外には送りません。",
          "Images become 128×128 blocks in 16 colors. The pictures, mask and settings are saved automatically in this browser. They never leave your device.",
          "Bildoj fariĝas 128×128 blokoj en 16 koloroj. La bildoj, masko kaj agordoj konserviĝas aŭtomate en ĉi tiu retumilo. Ili neniam forlasas vian aparaton.",
        )}
      </p>
      {unsaved && (
        <p className="error" role="alert">
          {t(
            "いまの内容を、このブラウザに保存できませんでした。ページを閉じると消えます。",
            "Could not save your work in this browser. It will be lost when you close the page.",
            "Ne eblis konservi vian laboron en ĉi tiu retumilo. Ĝi perdiĝos, kiam vi fermos la paĝon.",
          )}
        </p>
      )}
      {editing && editor?.cells && (
        <Editor
          title={t(`${names[editing]}を編集`, `Edit: ${names[editing]}`, `Redakti: ${names[editing]}`)}
          cells={editor.cells}
          draft={maker.editing?.draft}
          paints={PAINTS}
          firstPaint={editor.cells[0]!}
          colorOf={(color) => COLORS[color]!.rgb}
          underlays={under ? [{ name: t("もう 1 枚", "Other picture", "Alia bildo"), picture: under }] : []}
          fileName={`${editing}.png`}
          onDraft={(cells) => keepDraft(editing, cells)}
          onDone={(cells) => {
            edit(editing, cells);
            closeEditor();
          }}
          onClose={closeEditor}
        />
      )}
    </section>
  );
}
