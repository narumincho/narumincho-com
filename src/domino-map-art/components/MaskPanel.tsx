import { Download, Pencil, Upload, X } from "lucide-preact";
import { useMemo } from "preact/hooks";
import { type CellKind, kindOf, MASK_COLORS, maskOf, paintRgba, ROLES } from "../cells.ts";
import { t } from "../i18n.ts";
import { download, pngOf } from "../image.ts";
import type { Maker } from "../state.ts";
import { Editor } from "./Editor.tsx";
import { RgbaCanvas } from "./PictureCanvas.tsx";

const FILE_NAME = "mask.png";

const ROLE_NAMES = {
  Normal: t("落とす", "Falls", "Falas"),
  Fallen: t("床に置いておく", "Already on the floor", "Jam sur la planko"),
  Light: t("明かり", "Light", "Lumo"),
} as const;

const LEGEND: ReadonlyArray<readonly [CellKind, string]> = [
  ["dualNormal", `${t("色が変わる", "Changes", "Ŝanĝiĝas")}: ${ROLE_NAMES.Normal}`],
  ["dualFallen", `${t("色が変わる", "Changes", "Ŝanĝiĝas")}: ${ROLE_NAMES.Fallen}`],
  ["dualLight", `${t("色が変わる", "Changes", "Ŝanĝiĝas")}: ${ROLE_NAMES.Light}`],
  ["singleNormal", `${t("同じ色", "Same color", "Sama koloro")}: ${ROLE_NAMES.Normal}`],
  ["singleFallen", `${t("同じ色", "Same color", "Sama koloro")}: ${ROLE_NAMES.Fallen}`],
  ["singleLight", `${t("同じ色", "Same color", "Sama koloro")}: ${ROLE_NAMES.Light}`],
];

/** どのマスを落とすかを決めるところ */
export function MaskPanel({ maker }: { readonly maker: Maker }) {
  const { images, pictures, kinds: wanted, result, choose, edit, clearMask, editing, openEditor, keepDraft, closeEditor } = maker;
  // 自動のときは、つなぐために足したマスも入れて見せる
  const kinds = !images.mask && result && "plan" in result ? result.plan.kinds : wanted;
  const rgba = useMemo(() => kinds && paintRgba(kinds.length, (i) => MASK_COLORS[kinds[i]!]), [kinds]);
  const { before, after } = pictures;
  if (!kinds || !rgba || !before || !after) return null;
  const now = !images.mask
    ? t("自動で決めています", "Set automatically", "Aŭtomate difinita")
    : images.mask.sample
    ? t("サンプルのマスク", "Sample mask", "Ekzempla masko")
    : images.mask.source instanceof Uint8Array
    ? t("編集したマスク", "Edited mask", "Redaktita masko")
    : images.mask.name;
  return (
    <section className="panel">
      <h2>{t("マスク", "Mask", "Masko")}</h2>
      <p className="note">
        {t(
          "どのマスのブロックを落とすかを決めます。つながらないところは、自動で足します。",
          "This decides which cells fall. Cells that would not connect are added automatically.",
          "Ĉi tio decidas, kiuj ĉeloj falas. Mankantaj ligoj aldoniĝas aŭtomate.",
        )}
      </p>
      <div className="mask">
        <RgbaCanvas rgba={rgba} label={`${t("マスク", "Mask", "Masko")}: ${now}`} />
        <div className="mask-text">
          <small className="file-name">{now}</small>
          <button type="button" className="btn" onClick={() => openEditor("mask")}>
            <Pencil size={16} />
            {t("編集する", "Edit", "Redakti")}
          </button>
          {images.mask && (
            <button type="button" className="btn btn-small" onClick={clearMask}>
              <X size={14} />
              {t("自動に戻す", "Back to automatic", "Reen al aŭtomata")}
            </button>
          )}
        </div>
      </div>
      <details>
        <summary>{t("色の意味とファイル", "Colors and files", "Koloroj kaj dosieroj")}</summary>
        <ul className="legend">
          {LEGEND.map(([kind, name]) => (
            <li key={kind}>
              <span className="swatch" style={{ background: `rgb(${MASK_COLORS[kind].join(" ")})` }} />
              {name}
            </li>
          ))}
        </ul>
        <div className="buttons">
          <button type="button" className="btn btn-small" onClick={async () => download(await pngOf(rgba), "image/png", FILE_NAME)}>
            <Download size={16} />
            {t("マスクを保存", "Save the mask", "Konservi la maskon")}
          </button>
          <label className="btn btn-small">
            <Upload size={16} />
            {t("マスクを読み込む", "Load a mask", "Ŝargi maskon")}
            <input
              type="file"
              accept="image/*"
              className="visually-hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void choose("mask", file);
                event.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      </details>
      {editing?.slot === "mask" && (
        <Editor
          title={t("マスクを編集", "Edit the mask", "Redakti la maskon")}
          cells={maskOf(kinds)}
          draft={editing.draft}
          paints={(["Normal", "Fallen", "Light"] as const).map((role) => ({ value: ROLES.indexOf(role), name: ROLE_NAMES[role], rgb: MASK_COLORS[`dual${role}`] }))}
          firstPaint={ROLES.indexOf("Normal")}
          colorOf={(role, i) => MASK_COLORS[kindOf(role, before[i] !== after[i])]}
          underlays={[{ name: t("はじめ", "First", "Unua"), picture: before }, { name: t("あと", "After", "Poste"), picture: after }]}
          firstUnderlay={1}
          note={t(
            "2 枚の絵で同じ色のマスは、赤 (落とす)・橙 (床)・黄 (明かり) で表示します。",
            "Cells with the same color in both pictures are shown in red (falls), orange (floor) and yellow (light).",
            "Ĉeloj kun la sama koloro en ambaŭ bildoj aperas ruĝaj (falas), oranĝaj (planko) kaj flavaj (lumo).",
          )}
          fileName={FILE_NAME}
          onDraft={(cells) => keepDraft("mask", cells)}
          onDone={(cells) => {
            edit("mask", cells);
            closeEditor();
          }}
          onClose={closeEditor}
        />
      )}
    </section>
  );
}
