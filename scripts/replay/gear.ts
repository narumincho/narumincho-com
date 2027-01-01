// 防具とエリトラのテクスチャを、手元の Minecraft のものから作る。染色と装飾 (鍛冶型) は、ここで 1 枚に重ねておく
import { decode, type Img } from "./atlas.ts";
import type { Asset } from "./minecraft.ts";

const ARMOR = /^(leather|chainmail|iron|golden|diamond|netherite|turtle|copper)_(helmet|chestplate|leggings|boots)$/;
/** 染めていない革の色 */
const LEATHER = 0xa06540;
/** アイテムの名前と違う、テクスチャの名前 */
const TEXTURE_NAMES: Readonly<Record<string, string>> = { golden: "gold", turtle: "turtle_scute" };

/** 絵 b を絵 a の上に重ねる */
const lay = (a: Buffer, b: Buffer) => {
  for (let i = 0; i < a.length; i += 4) {
    const f = b[i + 3]! / 255;
    if (f === 0) continue;
    const under = (a[i + 3]! / 255) * (1 - f);
    for (let k = 0; k < 3; k++) a[i + k] = Math.round((b[i + k]! * f + a[i + k]! * under) / (f + under));
    a[i + 3] = Math.round((f + under) * 255);
  }
};

/** 身に着けたときのテクスチャ (64x32)。防具でもエリトラでもなければ undefined */
export async function gearTexture(asset: Asset, { id, trim, dye }: { id: string; trim?: [metal: string, pattern: string]; dye?: number }): Promise<Img | undefined> {
  // 1.21.2 で置き場所が変わったので、新しいほうから探す
  const image = async (...paths: ReadonlyArray<string>) => {
    const p = paths.map((e) => `textures/${e}.png`).find(asset.has);
    return p ? decode(asset.read(p)) : undefined;
  };
  if (id === "elytra") return image("entity/equipment/wings/elytra", "entity/elytra");
  const [, material, piece] = id.match(ARMOR) ?? [];
  if (!material) return undefined;
  const legs = piece === "leggings";
  const name = TEXTURE_NAMES[material] ?? material;
  const armor = (suffix: string) =>
    image(
      `entity/equipment/humanoid${legs ? "_leggings" : ""}/${name}${suffix}`,
      `models/armor/${material === "turtle" ? material : name}_layer_${legs ? 2 : 1}${suffix}`,
    );
  const base = await armor("");
  if (!base) return undefined;
  const data = Buffer.from(base.data);
  if (material === "leather") {
    const color = dye ?? LEATHER;
    for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) data[i + k] = (data[i + k]! * ((color >> (16 - k * 8)) & 255)) / 255;
    const overlay = await armor("_overlay");
    if (overlay) lay(data, overlay.data);
  }
  if (trim) {
    const [metal, pattern] = trim;
    const shape = await image(`trims/entity/humanoid${legs ? "_leggings" : ""}/${pattern}`, `trims/models/armor/${pattern}${legs ? "_leggings" : ""}`);
    const key = await image("trims/color_palettes/trim_palette");
    // 防具と同じ素材の装飾は、見分けられるように暗い色になる
    const colors = await image(...(metal === name ? [`trims/color_palettes/${metal}_darker`] : []), `trims/color_palettes/${metal}`);
    if (shape && key && colors && shape.data.length === data.length) {
      const rgb = (d: Buffer, i: number) => (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!;
      const at = new Map<number, number>();
      for (let i = 0; i < key.data.length; i += 4) if (key.data[i + 3]) at.set(rgb(key.data, i), i);
      const painted = Buffer.from(shape.data);
      for (let i = 0; i < painted.length; i += 4) {
        const j = at.get(rgb(painted, i));
        if (j !== undefined) for (let k = 0; k < 3; k++) painted[i + k] = colors.data[j + k]!;
      }
      lay(data, painted);
    }
  }
  return { ...base, data };
}
