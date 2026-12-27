import { Dices, Download, Upload, X } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { maskFromKinds } from "../cells.ts";
import { t } from "../i18n.ts";
import { download, pngOf } from "../image.ts";
import { type Maker, MAX_TOP_Y, MIN_FLOOR_Y, type Settings } from "../state.ts";

type ChoiceProps<T extends string> = {
  readonly title: string;
  readonly value: T;
  readonly options: readonly (readonly [value: T, label: string])[];
  readonly onChange: (value: T) => void;
};

function Choice<T extends string>({ title, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div className="field" role="group" aria-label={title}>
      <span>{title}</span>
      <span className="segmented">
        {options.map(([to, label]) => <button key={to} type="button" aria-pressed={to === value} onClick={() => onChange(to)}>{label}</button>)}
      </span>
    </div>
  );
}

type CheckProps = {
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly note: string;
  readonly children: ComponentChildren;
  readonly onChange: (checked: boolean) => void;
};

function Check({ checked, disabled = false, note, children, onChange }: CheckProps) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.currentTarget.checked)} />
      <span>
        {children}
        <small>{note}</small>
      </span>
    </label>
  );
}

type HeightProps = {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly children: ComponentChildren;
  readonly onChange: (value: number) => void;
};

function Height({ value, min, max, children, onChange }: HeightProps) {
  return (
    <label className="field">
      <span>{children}</span>
      <span className="height">
        Y ={" "}
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          onChange={(event) => {
            const to = event.currentTarget.valueAsNumber;
            const fixed = Number.isNaN(to) ? value : Math.min(max, Math.max(min, Math.round(to)));
            event.currentTarget.value = String(fixed);
            onChange(fixed);
          }}
        />
      </span>
    </label>
  );
}

export function SettingsPanel({ maker }: { readonly maker: Maker }) {
  const { settings, images, result, choose, clearMask } = maker;
  const change = (to: Partial<Settings>) => maker.change(to);
  const masked = images.mask !== undefined;
  return (
    <section className="panel">
      <h2>{t("作り方", "How to build it", "Kiel konstrui")}</h2>
      <Choice
        title={t("正方形でない画像", "Images that are not square", "Nekvadrataj bildoj")}
        value={settings.fit}
        options={[["cover", t("切り抜く", "Crop", "Tondi")], ["contain", t("全体を入れる", "Fit whole", "Tuta bildo")]]}
        onChange={(fit) => change({ fit })}
      />
      <Check
        checked={settings.dither}
        onChange={(dither) => change({ dither })}
        note={t("写真に向いています", "Good for photos", "Bona por fotoj")}
      >
        {t("色を混ぜる", "Mix colors", "Miksi kolorojn")}
      </Check>
      <Choice
        title={t("積み方", "Stacking", "Stakigo")}
        value={settings.shape}
        options={[["tall", t("高くのばす", "Tall", "Alta")], ["low", t("低くおさえる", "Low", "Malalta")]]}
        onChange={(shape) => change({ shape })}
      />
      <Height value={settings.floorY} min={MIN_FLOOR_Y} max={settings.topY - 1} onChange={(floorY) => change({ floorY })}>
        {t("落ちたあとの絵の高さ", "Height of the fallen picture", "Alto de la falinta bildo")}
      </Height>
      <Height value={settings.topY} min={settings.floorY + 1} max={MAX_TOP_Y} onChange={(topY) => change({ topY })}>
        {t("ブロックを置くいちばん上", "Highest place for blocks", "Plej alta loko por blokoj")}
      </Height>
      <button type="button" className="btn" onClick={() => change({ seed: settings.seed + 1 })}>
        <Dices size={17} />
        {t("別の並びにする", "Try another layout", "Provi alian aranĝon")}
      </button>

      <details>
        <summary>{t("細かい設定", "More settings", "Pliaj agordoj")}</summary>
        <Check
          checked={settings.fewer && !masked}
          disabled={masked}
          onChange={(fewer) => change({ fewer })}
          note={t(
            "枝の先のマスは、先に羊毛を床へ置きます。サーバーの負荷が減りますが、下から見ると次の絵が少し分かります",
            "Cells at the ends of branches start as wool on the floor. This lowers server load, but the next picture shows a little from below",
            "Ĉeloj ĉe la branĉofinoj komence estas lano sur la planko. Tio malpliigas la ŝarĝon de la servilo, sed la sekva bildo iom videblas de malsupre",
          )}
        >
          {t("落とすブロックを減らす", "Drop fewer blocks", "Faligi malpli da blokoj")}
        </Check>
        <Check
          checked={settings.light && !masked}
          disabled={masked}
          onChange={(light) => change({ light })}
          note={t("8 マスごとに、色付きガラスの下へ新緑色のフロッグライトを埋めます", "Puts a verdant froglight under stained glass every 8 blocks", "Metas verdan ranlumon sub kolora vitro ĉiun okan blokon")}
        >
          {t("床に明かりを入れる", "Light up the floor", "Lumigi la plankon")}
        </Check>

        <h3>{t("マスク", "Mask", "Masko")}</h3>
        <p className="note">
          {t(
            "どのマスのブロックを落とすかを、128×128 の画像で決められます。保存して描き直し、読み込んでください。つながらないところは、自動で足します。",
            "A 128×128 image can decide which cells fall. Save it, repaint it and load it back. Cells that would not connect are added automatically.",
            "128×128-bildo povas decidi, kiuj ĉeloj falas. Konservu ĝin, repentru kaj reŝargu. Mankantaj ligoj aldoniĝas aŭtomate.",
          )}
        </p>
        <ul className="legend">
          {([
            ["#151515", t("色が変わる: 落とす", "Changes: falls", "Ŝanĝiĝas: falas")],
            ["#586d2c", t("色が変わる: 床に置いておく", "Changes: already on the floor", "Ŝanĝiĝas: jam sur la planko")],
            ["#414141", t("色が変わる: 明かり", "Changes: light", "Ŝanĝiĝas: lumo")],
            ["#842c2c", t("同じ色: 落とす", "Same color: falls", "Sama koloro: falas")],
            ["#ba6d2c", t("同じ色: 床に置いておく", "Same color: already on the floor", "Sama koloro: jam sur la planko")],
            ["#c5c52c", t("同じ色: 明かり", "Same color: light", "Sama koloro: lumo")],
          ] as const).map(([color, label]) => (
            <li key={color}>
              <span className="swatch" style={{ background: color }} />
              {label}
            </li>
          ))}
        </ul>
        <div className="buttons">
          <button
            type="button"
            className="btn"
            disabled={!result || !("plan" in result)}
            onClick={async () => {
              if (result && "plan" in result) download(await pngOf(maskFromKinds(result.plan.kinds)), "image/png", "mask.png");
            }}
          >
            <Download size={16} />
            {t("マスクを保存", "Save the mask", "Konservi la maskon")}
          </button>
          <label className="btn">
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
        {images.mask && (
          <p className="mask-now">
            {images.mask.sample ? t("サンプルのマスクを使っています", "Using the sample mask", "Uzanta la ekzemplan maskon") : images.mask.name}
            <button type="button" className="btn btn-small" onClick={clearMask}>
              <X size={14} />
              {t("自動に戻す", "Back to automatic", "Reen al aŭtomata")}
            </button>
          </p>
        )}
      </details>
    </section>
  );
}
