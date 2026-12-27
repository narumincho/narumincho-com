import { ArrowDownUp, ImagePlus, RotateCcw } from "lucide-preact";
import { useState } from "preact/hooks";
import type { Picture } from "../color.ts";
import { t } from "../i18n.ts";
import type { Maker, Picked } from "../state.ts";
import { PictureCanvas } from "./PictureCanvas.tsx";

type PickerProps = {
  readonly title: string;
  readonly note: string;
  readonly picked: Picked | undefined;
  readonly picture: Picture | undefined;
  readonly onChoose: (file: File) => void;
};

function Picker({ title, note, picked, picture, onChoose }: PickerProps) {
  const [over, setOver] = useState(false);
  return (
    <label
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
        <span className="btn">
          <ImagePlus size={17} />
          {t("画像を選ぶ", "Choose an image", "Elekti bildon")}
        </span>
        <small className="file-name">{picked && (picked.sample ? t(`サンプル (${picked.name})`, `Sample (${picked.name})`, `Ekzemplo (${picked.name})`) : picked.name)}</small>
      </span>
      <input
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
  const { images, pictures, choose, swap, useSample } = maker;
  const sample = images.before?.sample && images.after?.sample && images.mask?.sample;
  return (
    <section className="panel">
      <h2>{t("2 枚の絵", "Two pictures", "Du bildoj")}</h2>
      <Picker
        title={t("はじめに見える絵", "First picture", "Unua bildo")}
        note={t("空中のカーペットで描く", "Drawn with carpets in the air", "El tapiŝoj en la aero")}
        picked={images.before}
        picture={pictures.before}
        onChoose={(file) => void choose("before", file)}
      />
      <button type="button" className="btn btn-swap" onClick={swap}>
        <ArrowDownUp size={16} />
        {t("入れ替える", "Swap", "Interŝanĝi")}
      </button>
      <Picker
        title={t("落ちたあとの絵", "Picture after the fall", "Bildo post la falo")}
        note={t("地面に落ちたコンクリートパウダーで描く", "Drawn with concrete powder on the ground", "El falinta betonpulvoro sur la grundo")}
        picked={images.after}
        picture={pictures.after}
        onChoose={(file) => void choose("after", file)}
      />
      <p className="note">
        {t(
          "画像は 128×128 マス・16 色に変えます。この端末の外には送りません。",
          "Images become 128×128 blocks in 16 colors. They never leave your device.",
          "Bildoj fariĝas 128×128 blokoj en 16 koloroj. Ili neniam forlasas vian aparaton.",
        )}
      </p>
      {!sample && (
        <button type="button" className="btn" onClick={useSample}>
          <RotateCcw size={16} />
          {t("サンプルに戻す", "Back to the sample", "Reen al la ekzemplo")}
        </button>
      )}
    </section>
  );
}
