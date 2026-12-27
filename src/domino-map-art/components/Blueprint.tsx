import { Download } from "lucide-preact";
import { useMemo, useState } from "preact/hooks";
import { countBlocks, placedBlocks } from "../blocks.ts";
import { hasPowder } from "../cells.ts";
import { COLORS, SIZE } from "../color.ts";
import { type Fall, TICKS_PER_SECOND } from "../fall.ts";
import { LANG_INDEX, number, t } from "../i18n.ts";
import { download } from "../image.ts";
import { gzip, litematicNbt } from "../litematic.ts";
import { type Plan, TRIGGER_HEIGHT } from "../plan.ts";

const FILE_NAME = "domino-map-art.litematic";

const DYED = [
  ["wool", t("羊毛", "Wool", "Lano")],
  ["concrete_powder", t("コンクリートパウダー", "Concrete Powder", "Betonpulvoro")],
  ["carpet", t("カーペット", "Carpet", "Tapiŝo")],
  ["stained_glass", t("色付きガラス", "Stained Glass", "Kolora vitro")],
] as const;

const OTHERS = [
  ["wall_torch", t("松明", "Torch", "Torĉo")],
  ["smooth_stone", t("滑らかな石", "Smooth Stone", "Glata ŝtono")],
  ["verdant_froglight", t("新緑色のフロッグライト", "Verdant Froglight", "Verda ranlumo")],
  ["stone", t("石 (壊すブロック)", "Stone (the block to break)", "Ŝtono (la rompota bloko)")],
] as const;

export function Blueprint({ plan, fall, floorY }: { readonly plan: Plan; readonly fall: Fall; readonly floorY: number }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const blocks = useMemo(() => placedBlocks(plan), [plan]);
  const counts = useMemo(() => countBlocks(blocks), [blocks]);
  const powders = useMemo(() => plan.kinds.filter(hasPowder).length, [plan]);
  const [x, z] = [plan.trigger % plan.size, Math.floor(plan.trigger / plan.size)];
  const amount = (id: string) => counts.get(id) ?? 0;

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const nbt = litematicNbt({
        blocks,
        size: plan.size,
        name: "Falling Domino Map Art",
        description: `Break the stone at x+${x} y+${TRIGGER_HEIGHT + 1} z+${z}. https://narumincho.com/apps/domino-map-art/`,
        now: Date.now(),
      });
      download(await gzip(nbt), "application/octet-stream", FILE_NAME);
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel">
      <h2>{t("設計図", "Schematic", "Skemo")}</h2>
      <dl className="facts">
        <div>
          <dt>{t("大きさ", "Size", "Grandeco")}</dt>
          <dd>{plan.size}×{plan.size}</dd>
        </div>
        <div>
          <dt>{t("いちばん高いブロック", "Highest block", "Plej alta bloko")}</dt>
          <dd>Y = {floorY + plan.top}</dd>
        </div>
        <div>
          <dt>{t("落ちるブロック", "Falling blocks", "Falantaj blokoj")}</dt>
          <dd>{number(powders)}</dd>
        </div>
        <div>
          <dt>{t("落ち終わるまで", "Time to fall", "Daŭro de la falo")}</dt>
          <dd>{t("約", "about", "ĉ.")} {Math.round(fall.end / TICKS_PER_SECOND)} {t("秒", "s", "s")}</dd>
        </div>
      </dl>
      <button type="button" className="btn btn-primary btn-download" disabled={busy} onClick={() => void save()}>
        <Download size={19} />
        {t("設計図をダウンロード (.litematic)", "Download the schematic (.litematic)", "Elŝuti la skemon (.litematic)")}
      </button>
      {failed && <p className="error" role="alert">{t("設計図を作れませんでした。ブラウザを新しくすると、作れることがあります。", "Could not make the schematic. Updating your browser may help.", "Ne eblis fari la skemon. Ĝisdatigi la retumilon eble helpos.")}</p>}
      <p className="note">
        {t(
          "Mod の Litematica で読み込む設計図です。Minecraft 1.20.4 の形式なので、それより新しい版の Litematica でも読み込めます。",
          "This is a schematic for the Litematica mod. It is in the Minecraft 1.20.4 format, which newer versions of Litematica can also load.",
          "Ĉi tio estas skemo por la modifo Litematica. Ĝi estas en la formato de Minecraft 1.20.4, kiun ankaŭ pli novaj versioj de Litematica povas ŝargi.",
        )}
      </p>
      <ol className="steps">
        <li>
          {plan.size === SIZE
            ? t(
              `設計図の北西の角の床を、X と Z が「128 の倍数 − 64」、Y が ${floorY - 1} の場所に合わせます。こうすると、地図 1 枚にちょうど収まります。`,
              `Place the northwest corner of the schematic's floor where X and Z are “a multiple of 128, minus 64” and Y is ${floorY - 1}. The art then fits exactly on one map.`,
              `Metu la nordokcidentan angulon de la planko tien, kie X kaj Z estas “oblo de 128, minus 64” kaj Y estas ${floorY - 1}. Tiam la bildo precize plenigas unu mapon.`,
            )
            : t(
              `設計図の床を、Y が ${floorY - 1} の好きな場所に合わせます。地図 1 枚より小さい地上絵です。`,
              `Place the schematic's floor anywhere you like at Y = ${floorY - 1}. This art is smaller than one map.`,
              `Metu la plankon de la skemo ie ajn ĉe Y = ${floorY - 1}. Ĉi tiu mapbildo estas pli malgranda ol unu mapo.`,
            )}
        </li>
        <li>
          {t(
            "下の段から順に置きます。松明を先に、その上のコンクリートパウダーとカーペットをあとに置きます。",
            "Build from the bottom up. Place each torch first, then the concrete powder and carpet on top of it.",
            "Konstruu de malsupre supren. Metu unue ĉiun torĉon, poste la betonpulvoron kaj tapiŝon sur ĝin.",
          )}
        </li>
        <li>
          {t(
            `角から東へ ${x}、南へ ${z} 進んだ、Y = ${floorY + TRIGGER_HEIGHT} の石を壊すと始まります。元には戻せないので、地図は先に描いておきます。`,
            `Break the stone ${x} blocks east and ${z} blocks south of the corner, at Y = ${floorY + TRIGGER_HEIGHT}, to start. It cannot be undone, so draw your map of the first picture beforehand.`,
            `Rompu la ŝtonon ${x} blokojn oriente kaj ${z} blokojn sude de la angulo, ĉe Y = ${floorY + TRIGGER_HEIGHT}, por komenci. Tio ne estas malfarebla, do desegnu la mapon de la unua bildo antaŭe.`,
          )}
        </li>
      </ol>

      <details>
        <summary>{t("必要なブロック", "Blocks you need", "Bezonataj blokoj")}</summary>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th scope="col">{t("色", "Color", "Koloro")}</th>
                {DYED.map(([type, name]) => <th key={type} scope="col">{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {COLORS.filter(({ id }) => DYED.some(([type]) => amount(`${id}_${type}`) > 0)).map(({ id, rgb, name }) => (
                <tr key={id}>
                  <th scope="row">
                    <span className="swatch" style={{ background: `rgb(${rgb.join(" ")})` }} />
                    {name[LANG_INDEX]}
                  </th>
                  {DYED.map(([type]) => <td key={type}>{amount(`${id}_${type}`) > 0 ? number(amount(`${id}_${type}`)) : ""}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="others">
          {OTHERS.filter(([id]) => amount(id) > 0).map(([id, name]) => <li key={id}>{name}: <b>{number(amount(id))}</b></li>)}
        </ul>
      </details>
    </section>
  );
}
