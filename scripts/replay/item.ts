// アイテム (ItemStack) を読む。バージョンごとに付加情報の並びが違うので pv (プロトコル番号) で分ける。
// 767: 1.21, 769: 1.21.4, 770: 1.21.5, 772: 1.21.8, 774: 1.21.11, 777: 26.3

import type { Reader } from "./buffer.ts";

/** components は、付加情報の名前 → 値 */
export interface Stack {
  id: number;
  count: number;
  components: Record<string, any>;
}

const sound = (r: Reader) => (r.varint() === 0 ? (r.str(), r.opt(() => r.f32())) : undefined);
const holderSet = (r: Reader) => {
  const n = r.varint();
  if (n === 0) return r.str();
  return Array.from({ length: n - 1 }, () => r.varint());
};
const effect = (r: Reader): number => {
  const id = r.varint();
  const details = () => {
    r.varint();
    r.varint();
    r.bytes(3);
    r.opt(details);
  };
  details();
  return id;
};
/** 花火の星 1 つ。形は 0 小玉, 1 大玉, 2 星形, 3 クリーパー形, 4 破裂形 */
export interface Explosion {
  shape: number;
  colors: ReadonlyArray<number>;
  fade: ReadonlyArray<number>;
  trail: boolean;
  twinkle: boolean;
}

const explosion = (r: Reader): Explosion => ({ shape: r.varint(), colors: r.list(() => r.i32()), fade: r.list(() => r.i32()), trail: r.bool(), twinkle: r.bool() });
const properties = (r: Reader) => r.list(() => ({ name: r.str(), value: r.str(), signature: r.opt(() => r.str()) }));
const unit = () => true;
const nbt = (r: Reader) => r.nbt();
const varint = (r: Reader) => r.varint();
const string = (r: Reader) => r.str();
const enchantments = (r: Reader, pv: number) => {
  r.list(() => (r.varint(), r.varint()));
  if (pv < 770) r.bool();
};
const typedNbt = (r: Reader, pv: number) => (pv >= 773 ? (r.varint(), r.nbt()) : r.nbt());
const noInline = (r: Reader) => {
  const n = r.varint();
  if (n === 0) throw new Error("登録されていない値");
  return n;
};

const COMPONENTS: Record<string, (r: Reader, pv: number, types: string[]) => any> = {
  custom_data: nbt,
  max_stack_size: varint,
  max_damage: varint,
  damage: varint,
  unbreakable: (r, pv) => (pv < 770 ? r.bool() : true),
  custom_name: nbt,
  item_name: nbt,
  item_model: string,
  lore: (r) => r.list(() => r.nbt()),
  rarity: varint,
  enchantments,
  stored_enchantments: enchantments,
  attribute_modifiers: (r, pv) => {
    r.list(() => {
      r.varint();
      r.str();
      r.f64();
      r.varint();
      r.varint();
      if (pv >= 771 && r.varint() === 2) r.nbt();
    });
    if (pv < 770) r.bool();
  },
  custom_model_data: (r, pv) => {
    if (pv < 769) return r.varint();
    r.list(() => r.f32());
    r.list(() => r.bool());
    r.list(() => r.str());
    r.list(() => r.i32());
  },
  hide_additional_tooltip: unit,
  hide_tooltip: unit,
  tooltip_display: (r) => (r.bool(), r.list(() => r.varint())),
  repair_cost: varint,
  creative_slot_lock: unit,
  enchantment_glint_override: (r) => r.bool(),
  intangible_projectile: nbt,
  food: (r, pv) => {
    r.varint();
    r.f32();
    r.bool();
    if (pv < 769) {
      r.f32();
      if (r.bool()) throw new Error("食べ物の変換先は読めません");
      r.list(() => (effect(r), r.f32()));
    }
  },
  fire_resistant: unit,
  damage_resistant: string,
  use_cooldown: (r) => (r.f32(), r.opt(() => r.str())),
  use_remainder: (r, pv, types) => readStack(r, pv, types),
  weapon: (r) => (r.varint(), r.f32()),
  tool: (r, pv) => {
    r.list(() => (holderSet(r), r.opt(() => r.f32()), r.opt(() => r.bool())));
    r.f32();
    r.varint();
    if (pv >= 770) r.bool();
  },
  enchantable: varint,
  equippable: (r, pv) => {
    r.varint();
    sound(r);
    r.opt(() => r.str());
    r.opt(() => r.str());
    r.opt(() => holderSet(r));
    r.bytes(pv >= 771 ? 5 : pv >= 770 ? 4 : 3);
    if (pv >= 771) sound(r);
  },
  repairable: holderSet,
  glider: unit,
  tooltip_style: string,
  dyed_color: (r, pv) => {
    const c = r.i32();
    if (pv < 770) r.bool();
    return c;
  },
  map_color: (r) => r.i32(),
  map_id: varint,
  map_decorations: nbt,
  map_post_processing: varint,
  charged_projectiles: (r, pv, types) => r.list(() => readStack(r, pv, types)),
  bundle_contents: (r, pv, types) => r.list(() => readStack(r, pv, types)),
  container: (r, pv, types) => r.list(() => readStack(r, pv, types)),
  potion_contents: (r, pv) => {
    const potion = r.opt(() => r.varint());
    const color = r.opt(() => r.i32());
    r.list(() => effect(r));
    if (pv >= 769) r.opt(() => r.str());
    return { potion, color };
  },
  potion_duration_scale: (r) => r.f32(),
  suspicious_stew_effects: (r) => r.list(() => (r.varint(), r.varint())),
  writable_book_content: (r) => r.list(() => (r.str(), r.opt(() => r.str()))),
  written_book_content: (r) => {
    r.str();
    r.opt(() => r.str());
    r.str();
    r.varint();
    r.list(() => (r.nbt(), r.opt(() => r.nbt())));
    r.bool();
  },
  trim: (r, pv) => {
    const [material, pattern] = [noInline(r) - 1, noInline(r) - 1];
    if (pv < 770) r.bool();
    return { material, pattern };
  },
  debug_stick_state: nbt,
  entity_data: typedNbt,
  bucket_entity_data: nbt,
  block_entity_data: typedNbt,
  instrument: (r, pv) => (pv < 770 || pv >= 777 ? noInline(r) : r.bool() ? noInline(r) : r.str()),
  ominous_bottle_amplifier: varint,
  jukebox_playable: (r, pv) => {
    if (pv >= 777 || r.bool()) noInline(r);
    else r.str();
    if (pv < 770) r.bool();
  },
  recipes: nbt,
  lodestone_tracker: (r) => (r.opt(() => (r.str(), r.i64())), r.bool()),
  firework_explosion: explosion,
  fireworks: (r) => (r.varint(), r.list(() => explosion(r))),
  profile: (r, pv) => {
    if (pv < 773) {
      const name = r.opt(() => r.str());
      r.opt(() => r.uuid());
      return { name, properties: properties(r) };
    }
    const full = r.bool();
    let name;
    if (full) {
      r.uuid();
      name = r.str();
    } else {
      name = r.opt(() => r.str());
      r.opt(() => r.uuid());
    }
    const p = properties(r);
    for (let i = 0; i < 3; i++) r.opt(() => r.str());
    r.opt(() => r.bool());
    return { name, properties: p };
  },
  note_block_sound: string,
  banner_patterns: (r) => r.list(() => [noInline(r), r.varint()]),
  base_color: varint,
  pot_decorations: (r) => r.list(() => r.varint()),
  block_state: (r) => r.list(() => [r.str(), r.str()]),
  bees: (r, pv) => r.list(() => (typedNbt(r, pv), r.varint(), r.varint())),
  lock: nbt,
  container_loot: nbt,
  break_sound: sound,
};

/** @param types 付加情報の番号 → 名前 */
export function readStack(r: Reader, pv: number, types: string[]): Stack | undefined {
  const count = r.varint();
  if (count <= 0) return undefined;
  const id = r.varint();
  const added = r.varint();
  const removed = r.varint();
  const components: Record<string, any> = {};
  for (let i = 0; i < added; i++) {
    const name = types[r.varint()] ?? "?";
    const read = COMPONENTS[name] ?? (/_color$|\/(variant|color|collar|size|pattern|sound_variant)$/.test(name) ? varint : undefined);
    if (!read) throw new Error(`アイテムの付加情報 ${name} は読めません`);
    components[name] = read(r, pv, types);
  }
  for (let i = 0; i < removed; i++) r.varint();
  return { id, count, components };
}

export { properties };
