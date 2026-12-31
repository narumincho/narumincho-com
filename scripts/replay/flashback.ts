// Flashback (https://modrinth.com/mod/flashback) の録画を読み、プレイヤーの動き・持ち物・チャット・ブロックの変化を取り出す
import { Reader, Zip } from "./buffer.ts";
import { properties, readStack, type Stack } from "./item.ts";
import type { Ids } from "./minecraft.ts";

/** 位置と向き。[tick, x, y, z, yaw, pitch, 次元] */
export type Position = [tick: number, x: number, y: number, z: number, yaw: number, pitch: number, dimension: string];
/** 値の変わった時刻と、その値 */
export type Log<T> = [tick: number, value: T][];
type Place = [x: number, y: number, z: number];

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface Profile {
  uuid: string;
  name: string;
  textures?: string | undefined;
  local: boolean;
}

/**
 * プレイヤーごとの記録。on は見えていた区間。
 * ride は乗っている人の UUID とあいだに挟まっているものの数、parts はスキンの表示設定 (1 マント, 2 上着, … 64 帽子)、
 * arm は利き手 (0 左, 1 右)、use は手のものを使っているか (1 使っている, 2 逆の手)
 */
export interface Player {
  uuid: string;
  pos: Position[];
  on: [from: number, to: number][];
  head: Log<string>;
  chest: Log<string>;
  legs: Log<string>;
  feet: Log<string>;
  hand: Log<string>;
  offhand: Log<string>;
  parts: Log<number>;
  arm: Log<number>;
  use: Log<number>;
  pose: Log<number>;
  sit: Log<number>;
  ride: Log<string>;
  /** 見え始めた時刻。見えていなければ null */
  open: number | null;
  /** 今の entity id */
  entity?: number;
}

/** 額縁 */
export interface Frame {
  x: number;
  y: number;
  z: number;
  facing: number;
  item: Stack | undefined;
  rotation: number;
  glow: boolean;
  dimension: string;
}

/** 絵画。variant は variants の番号か、その場で決められたもの */
export interface Painting {
  x: number;
  y: number;
  z: number;
  facing: number;
  variant: number | { width: number; height: number; asset_id: string } | undefined;
  dimension: string;
}

/** 落ちているアイテム */
export interface Drop {
  t0: number;
  t1: number;
  p: [tick: number, x: number, y: number, z: number][];
  item: Stack | undefined;
  dimension: string;
}

/** 落ちていくブロック。state はブロックの状態の番号 */
export interface Fall {
  t0: number;
  t1: number;
  p: [tick: number, x: number, y: number, z: number][];
  state: number;
  dimension: string;
}

/** 打ち上がった花火。burst は開いた時刻 */
export interface Rocket {
  t0: number;
  burst: number | undefined;
  from: Place;
  to: Place;
  item: Stack | undefined;
  dimension: string;
}

interface Entity {
  id: number;
  uuid: string;
  type: string;
  /** 乗っているものの entity id */
  vehicle?: number | undefined;
  player?: Player;
  drop?: Drop;
  fall?: Fall;
  rocket?: Rocket;
  frame?: Frame;
  painting?: Painting;
}

/** サーバーが番号の順に送ってくるものの 1 つ */
export interface Registered {
  name: string;
  data: any;
}

/** 録画から取り出したもの */
export interface Recording {
  zip: Zip;
  meta: any;
  /** 通信の版の番号 */
  pv: number;
  ids: Ids;
  ticks: number;
  profiles: Map<string, Profile>;
  players: Map<string, Player>;
  /** [tick, 本文の NBT, 話した人] */
  chat: [tick: number, body: any, sender?: string][];
  /** [tick, 番号, 次元] キャッシュされたチャンク。Buffer のものもある */
  chunks: [tick: number, chunk: number | Buffer, dimension: string][];
  blocks: [tick: number, x: number, y: number, z: number, state: number, dimension: string][];
  /** 角笛が鳴った時刻と、音の番号 */
  horns: [tick: number, sound: number][];
  frames: Map<string, Frame>;
  paintings: Map<string, Painting>;
  /** 絵画の種類 (番号順) */
  variants: ReadonlyArray<Registered>;
  drops: Drop[];
  falls: Fall[];
  rockets: Rocket[];
  /** サーバーが知らせてきたゲーム内の時刻 [tick, 時刻 (1 日 24000), 進んでいるか] */
  time: [tick: number, at: number, runs: boolean][];
  /** 雨と雷の強さ (0〜1) */
  rain: Log<number>;
  thunder: Log<number>;
  /** 地図の番号 → 128x128 の色番号 */
  maps: Map<number, Uint8Array>;
  /** バイオームの一覧 (番号順) */
  biomes: ReadonlyArray<Registered>;
  /** 防具の装飾の、素材と模様の名前 (番号順) */
  trims: { material: ReadonlyArray<string>; pattern: ReadonlyArray<string> };
  dimensions: [tick: number, dimension: string][];
  warnings: Map<string, number>;
  describe: (item: Stack, worn?: boolean) => string;
}

/** 文字の部品 (NBT) を装飾なしの文字にする */
export function plain(c: any): string {
  if (c === undefined || c === null) return "";
  if (typeof c === "string") return c.replace(/§./g, "");
  if (Array.isArray(c)) return c.map(plain).join("");
  if (typeof c !== "object") return String(c);
  let s = "";
  if (typeof c.text === "string") s += plain(c.text);
  else if (typeof c[""] === "string") s += plain(c[""]);
  if (c.translate === "%s") s += plain(c.with ?? []);
  else if (c.translate) s += c.translate + (c.with ? `(${c.with.map(plain).join(", ")})` : "");
  return s + plain(c.extra ?? []);
}

/** 1.21.9 からの速度の表し方を読み飛ばす */
const skipLpVec3 = (r: Reader) => {
  const a = r.u8();
  if (a === 0) return;
  r.bytes(5);
  if (a & 4) r.varint();
};

/** 装備の場所の番号 → 記録するもの */
const WORN: Record<number, "hand" | "offhand" | "feet" | "legs" | "chest" | "head"> = { 0: "hand", 1: "offhand", 2: "feet", 3: "legs", 4: "chest", 5: "head" };

/** @param file 録画の zip */
export function readFlashback(file: string, loadIds: (version: string) => Ids): Recording {
  const zip = new Zip(file);
  const meta = zip.json("metadata.json");
  const pv: number = meta.protocol_version;
  const ids = loadIds(meta.version_string);
  const packetName: string[] = [];
  for (const [k, v] of Object.entries(ids.packets)) packetName[v] = k;
  const registryPacket = ids.configuration.registry_data;
  const redstoneBlock = ids.items.indexOf("redstone_block");

  const out: Omit<Recording, "describe"> = {
    zip,
    meta,
    pv,
    ids,
    ticks: 0,
    profiles: new Map(),
    players: new Map(),
    chat: [],
    chunks: [],
    blocks: [],
    horns: [],
    frames: new Map(),
    paintings: new Map(),
    variants: [],
    drops: [],
    falls: [],
    rockets: [],
    time: [],
    rain: [],
    thunder: [],
    maps: new Map(),
    biomes: [],
    trims: { material: [], pattern: [] },
    dimensions: [],
    warnings: new Map(),
  };
  const warn = (m: string) => out.warnings.set(m, (out.warnings.get(m) ?? 0) + 1);

  let tick = 0;
  let dimension = "";
  const entities = new Map<number, Entity>();
  let localId = -1;

  const player = (uuid: string): Player => {
    let p = out.players.get(uuid);
    if (!p) out.players.set(uuid, (p = { uuid, pos: [], on: [], head: [], chest: [], legs: [], feet: [], hand: [], offhand: [], parts: [], arm: [], use: [], pose: [], sit: [], ride: [], open: null }));
    return p;
  };
  const push = <T>(list: Log<T>, value: T) => {
    if (list.length === 0 || list.at(-1)![1] !== value) list.push([tick, value]);
  };
  /** 乗り降りがあったので、だれがだれに乗っているかを、この tick の終わりに調べ直す */
  let mounted = false;
  const stand = (e: Entity) => {
    e.vehicle = undefined;
    mounted = true;
    if (e.player) push(e.player.sit, 0);
  };
  /**
   * 乗っている相手が人なら、その人と、あいだに挟まっているものの数。
   * 人の上に座るときは、サーバーが見えないもの (area_effect_cloud) をあいだに挟んで高さを合わせている
   */
  const carrier = (e: Entity): string => {
    let between = 0;
    for (let v = entities.get(e.vehicle!); v && between < 8; v = entities.get(v.vehicle!), between++) {
      if (v.player) return `${v.player.uuid} ${between}`;
    }
    return "";
  };
  const remove = (id: number) => {
    const e = entities.get(id);
    if (!e) return;
    entities.delete(id);
    // 乗っていたもの (階段などに座るときの見えない椅子や、ほかの人) が消えたら、ゲームと同じように降りる。
    // このときサーバーは、降りたことを別には知らせてこない
    for (const rider of entities.values()) if (rider.vehicle === id) stand(rider);
    if (e.player) {
      const p = e.player;
      if (p.open !== null && p.entity === id) {
        p.on.push([p.open, tick]);
        p.open = null;
      }
    }
    if (e.drop) e.drop.t1 = tick;
    if (e.fall) e.fall.t1 = tick;
  };
  const move = (e: Entity, x: number, y: number, z: number, yaw: number, pitch: number) => {
    if (e.player) e.player.pos.push([tick, x, y, z, yaw, pitch, dimension]);
    if (e.drop) e.drop.p.push([tick, x, y, z]);
    if (e.fall) e.fall.p.push([tick, x, y, z]);
    if (e.rocket) e.rocket.to = [x, y, z];
  };
  const add = (id: number, uuid: string, type: string, x: number, y: number, z: number, data: number) => {
    remove(id);
    const e: Entity = { id, uuid, type };
    entities.set(id, e);
    if (type === "player") {
      const p = (e.player = player(uuid));
      if (p.open !== null) p.on.push([p.open, tick]);
      p.open = tick;
      p.entity = id;
      push(p.head, "");
      push(p.pose, 0);
      push(p.sit, 0);
      p.pos.push([tick, x, y, z, 0, 0, dimension]);
    } else if (type === "item") {
      e.drop = { t0: tick, t1: Infinity, p: [[tick, x, y, z]], item: undefined, dimension };
      out.drops.push(e.drop);
    } else if (type === "falling_block") {
      e.fall = { t0: tick, t1: Infinity, p: [[tick, x, y, z]], state: data, dimension };
      out.falls.push(e.fall);
    } else if (type === "firework_rocket") {
      e.rocket = { t0: tick, burst: undefined, from: [x, y, z], to: [x, y, z], item: undefined, dimension };
      out.rockets.push(e.rocket);
    } else if (type === "item_frame" || type === "glow_item_frame") {
      e.frame = { x, y, z, facing: data, item: undefined, rotation: 0, glow: type !== "item_frame", dimension };
      out.frames.set(`${dimension},${x},${y},${z},${data}`, e.frame);
    } else if (type === "painting") {
      e.painting = { x, y, z, facing: data, variant: undefined, dimension };
      out.paintings.set(`${dimension},${x},${y},${z},${data}`, e.painting);
    }
  };

  const stack = (r: Reader): Stack | undefined => readStack(r, pv, ids.components);
  /** プレイヤーの状態。値の型の番号は版で変わるので、何番目の値かで読み分ける。必要なのは姿勢・手の使い方・利き手・スキンの表示設定だけ */
  const playerData = (p: Player, r: Reader) => {
    const [parts, arm] = pv >= 773 ? [16, 15] as const : [17, 18] as const;
    for (;;) {
      const index = r.u8();
      if (index > Math.max(parts, arm)) return;
      r.varint();
      if (index === parts) push(p.parts, r.u8());
      else if (index === arm) push(p.arm, r.u8());
      else if (index === 6) push(p.pose, r.varint());
      else if (index === 8) push(p.use, r.u8() & 3);
      else if (index === 0) r.i8();
      else if (index === 2) r.opt(() => r.nbt());
      else if (index === 3 || index === 4 || index === 5 || index === 11) r.bool();
      else if (index === 9 || (index === 15 && pv < 773)) r.f32();
      // ポーションの効果の粒。色が付いているものしか出てこない
      else if (index === 10) r.list(() => (r.varint(), r.i32()));
      else if (index === 14) r.opt(() => r.i64());
      else r.varint();
    }
  };
  /** エンティティの状態。必要なのはアイテムと、額縁と絵画の向きや種類だけなので、そこまで読む */
  const metadata = (e: Entity, r: Reader) => {
    for (;;) {
      const index = r.u8();
      if (index === 255) return;
      const type = r.varint();
      let v: any;
      if (type === 0) v = r.i8();
      else if (type === 1) v = r.varint();
      else if (type === 2) v = r.varlong();
      else if (type === 3) v = r.f32();
      else if (type === 4) v = r.str();
      else if (type === 5) v = r.nbt();
      else if (type === 6) v = r.opt(() => r.nbt());
      else if (type === 7) v = stack(r);
      else if (type === 8) v = r.bool();
      else if (type === 12) v = r.varint();
      else if (index === 6) v = r.varint();
      else if (e.painting && index >= 8) {
        const id = r.varint();
        e.painting.variant = id > 0 ? id - 1 : { width: r.varint(), height: r.varint(), asset_id: r.str() };
        return;
      } else return;
      if (type === 7 && e.drop) e.drop.item = v ?? e.drop.item;
      if (type === 7 && e.rocket) {
        e.rocket.item = v;
        return;
      }
      if (type === 7 && e.frame && index >= 8) e.frame.item = v;
      if (type === 1 && e.frame && index >= 9) e.frame.rotation = v;
      if (type === 12 && (e.frame ?? e.painting)) (e.frame ?? e.painting)!.facing = v;
    }
  };

  /** 音。必要なのは角笛だけ */
  const sound = (r: Reader) => {
    const id = r.varint();
    const n = (id === 0 ? r.str() : ids.sounds[id - 1])?.match(/goat_horn\.sound\.(\d)$/)?.[1];
    if (n !== undefined) out.horns.push([tick, Number(n)]);
  };
  const packets: Record<string, (r: Reader) => void> = {
    sound,
    sound_entity: sound,
    login(r) {
      localId = r.i32();
      r.bool();
      r.list(() => r.str());
      for (let i = 0; i < 3; i++) r.varint();
      r.bytes(3);
      r.varint();
      dimension = r.str();
      out.dimensions.push([tick, dimension]);
    },
    respawn(r) {
      r.varint();
      const d = r.str();
      if (d !== dimension) for (const id of [...entities.keys()]) if (id !== localId) remove(id);
      dimension = d;
      out.dimensions.push([tick, dimension]);
    },
    add_entity(r) {
      const id = r.varint();
      const uuid = r.uuid();
      const type = ids.entities[r.varint()]!;
      const x = r.f64();
      const y = r.f64();
      const z = r.f64();
      if (pv >= 773) skipLpVec3(r);
      r.bytes(3);
      add(id, uuid, type, x, y, z, r.varint());
    },
    remove_entities(r) {
      r.list(() => remove(r.varint()));
    },
    set_entity_data(r) {
      const e = entities.get(r.varint());
      if (e?.player) playerData(e.player, r);
      else if (e?.drop || e?.frame || e?.painting || e?.rocket) metadata(e, r);
    },
    set_equipment(r) {
      const e = entities.get(r.varint());
      if (!e?.player) return;
      const from = r.o;
      try {
        for (;;) {
          const slot = r.u8();
          const item = stack(r);
          const kind = WORN[slot & 127];
          if (kind) push(e.player[kind], !item ? "" : kind.endsWith("hand") ? describeHeld(item) : describe(item, true));
          if (slot < 128) return;
        }
      } catch (error) {
        warn(`装備: ${messageOf(error)}`);
        // 途中の道具が読めなくても、頭は最後に来るので末尾がレッドストーンブロックかは分かる
        const tail = r.b.subarray(from);
        const n = Buffer.from([5, 1, (redstoneBlock & 127) | 128, redstoneBlock >> 7, 0, 0]);
        if (tail.subarray(-n.length).equals(n)) push(e.player.head, JSON.stringify({ id: "redstone_block" }));
        else if (tail.subarray(-2).equals(Buffer.from([5, 0]))) push(e.player.head, "");
      }
    },
    entity_event(r) {
      const e = entities.get(r.i32());
      if (e?.rocket && r.u8() === 17) e.rocket.burst = tick;
    },
    set_time(r) {
      r.i64();
      // 26.1 からは、次元ごとの時計の並び [番号, 時刻, 端数, 速さ]
      if (pv >= 775) {
        const [clock] = r.list(() => (r.varint(), { at: Number(r.varlong()), part: r.f32(), rate: r.f32() }));
        if (clock) out.time.push([tick, clock.at, clock.rate > 0]);
        return;
      }
      const at = Number(r.i64());
      // 1.21.1 までは、負の数で「止まっている」ことを表す
      out.time.push(pv >= 768 ? [tick, at, r.bool()] : [tick, Math.abs(at), at > 0]);
    },
    game_event(r) {
      const id = r.u8();
      const value = r.f32();
      if (id === 7) push(out.rain, value);
      else if (id === 8) push(out.thunder, value);
    },
    set_passengers(r) {
      const vehicle = r.varint();
      const riders: ReadonlySet<number> = new Set(r.list(() => r.varint()));
      // 知らないものに乗ったという知らせは、ゲームと同じように無視する
      if (!entities.has(vehicle)) return warn("知らないものに乗った");
      mounted = true;
      for (const [id, e] of entities) {
        if (riders.has(id)) {
          e.vehicle = vehicle;
          if (e.player) push(e.player.sit, 1);
        } else if (e.vehicle === vehicle) stand(e);
      }
    },
    player_info_update(r) {
      const actions = r.u8();
      r.list(() => {
        const uuid = r.uuid();
        if (actions & 1) {
          const name = r.str();
          const textures = properties(r).find((p) => p.name === "textures")?.value;
          const old = out.profiles.get(uuid);
          out.profiles.set(uuid, { uuid, name, textures: textures ?? old?.textures, local: old?.local ?? false });
        }
        if (actions & 2) r.opt(() => (r.uuid(), r.i64(), r.bytes(r.varint()), r.bytes(r.varint())));
        if (actions & 4) r.varint();
        if (actions & 8) r.bool();
        if (actions & 16) r.varint();
        if (actions & 32) r.opt(() => r.nbt());
        if (actions & 64) r.varint();
        if (actions & 128) r.bool();
      });
    },
    block_update(r) {
      const [x, y, z] = r.pos();
      out.blocks.push([tick, x, y, z, r.varint(), dimension]);
    },
    section_blocks_update(r) {
      const v = r.i64();
      const sx = Number(v >> 42n);
      const sy = Number(BigInt.asIntN(20, v));
      const sz = Number(BigInt.asIntN(22, v >> 20n));
      r.list(() => {
        const c = r.varlong();
        const l = Number(c & 4095n);
        out.blocks.push([tick, sx * 16 + (l >> 8), sy * 16 + (l & 15), sz * 16 + ((l >> 4) & 15), Number(c >> 12n), dimension]);
      });
    },
    level_chunk_with_light(r) {
      out.chunks.push([tick, Buffer.from(r.b.subarray(r.o)), dimension]);
    },
    system_chat(r) {
      const c = r.nbt();
      if (!r.bool()) out.chat.push([tick, c]);
    },
    disguised_chat(r) {
      const c = r.nbt();
      r.varint();
      out.chat.push([tick, c, plain(r.nbt())]);
    },
    player_chat(r) {
      if (pv >= 770) r.varint();
      const uuid = r.uuid();
      r.varint();
      r.opt(() => r.bytes(256));
      out.chat.push([tick, r.str(), out.profiles.get(uuid)?.name ?? "?"]);
    },
    map_item_data(r) {
      const id = r.varint();
      r.bytes(2);
      r.opt(() => r.list(() => (r.varint(), r.bytes(3), r.opt(() => r.nbt()))));
      const w = r.u8();
      if (w === 0) return;
      const h = r.u8();
      const x = r.u8();
      const y = r.u8();
      const data = r.bytes(r.varint());
      let map = out.maps.get(id);
      if (!map) out.maps.set(id, (map = new Uint8Array(128 * 128)));
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) map[(y + j) * 128 + x + i] = data[j * w + i]!;
    },
  };
  /** 手に持っているものを比べやすい文字にする。名前は出さないので、見た目に関わるものだけ */
  const describeHeld = (item: Stack): string => {
    const { custom_name, item_name, profile, dyed_color, potion_contents } = item.components;
    const label = plain(custom_name ?? item_name);
    return JSON.stringify({
      id: ids.items[item.id],
      label: /パトランプ|眼鏡|メガネ|めがね|サングラス/.test(label) ? label : undefined,
      profile: profile?.properties?.find((p: { name: string }) => p.name === "textures")?.value,
      dye: dyed_color === undefined ? undefined : dyed_color & 0xffffff,
      potion: potion_contents && (potion_contents.color === undefined ? ids.potions[potion_contents.potion] : potion_contents.color & 0xffffff),
    });
  };
  /** アイテムを比べやすい文字にする。身に着けているもの (worn) は、染色と装飾も入れる */
  const describe = (item: Stack, worn = false): string => {
    const { custom_name, item_name, profile, trim, dyed_color } = item.components;
    return JSON.stringify({
      id: ids.items[item.id],
      label: plain(custom_name ?? item_name) || undefined,
      profile: profile?.properties?.find((p: { name: string }) => p.name === "textures")?.value,
      ...(worn && trim ? { trim: [out.trims.material[trim.material], out.trims.pattern[trim.pattern]] } : {}),
      ...(worn && dyed_color !== undefined ? { dye: dyed_color & 0xffffff } : {}),
    });
  };

  const actions: Record<string, (r: Reader) => void> = {
    next_tick() {
      if (mounted) for (const e of entities.values()) if (e.player) push(e.player.ride, carrier(e));
      mounted = false;
      tick++;
    },
    game_packet(r) {
      const name = packetName[r.varint()]!;
      const f = packets[name];
      if (!f) return;
      try {
        f(r);
      } catch (error) {
        warn(`${name}: ${messageOf(error)}`);
      }
    },
    configuration_packet(r) {
      if (r.varint() !== registryPacket) return;
      const registry = r.str().replace("minecraft:", "");
      if (!/^(worldgen\/biome|trim_material|trim_pattern|painting_variant)$/.test(registry)) return;
      const list = r.list(() => ({ name: r.str().replace("minecraft:", ""), data: r.opt(() => r.nbt()) }));
      if (registry === "worldgen/biome") out.biomes = list;
      else if (registry === "painting_variant") out.variants = list;
      else if (registry === "trim_material") out.trims.material = list.map((e) => e.name);
      else out.trims.pattern = list.map((e) => e.name);
    },
    create_local_player(r) {
      const uuid = r.uuid();
      const [x, y, z] = [r.f64(), r.f64(), r.f64()];
      r.bytes(12 + 24);
      if (r.uuid() !== uuid) return warn("録画した人のプロフィールが読めません");
      const name = r.str();
      const textures = properties(r).find((p) => p.name === "textures")?.value;
      out.profiles.set(uuid, { uuid, name, textures, local: true });
      add(localId, uuid, "player", x, y, z, 0);
    },
    move_entities(r) {
      r.list(() => {
        const d = r.str();
        r.list(() => {
          const e = entities.get(r.varint());
          const [x, y, z] = [r.f64(), r.f64(), r.f64()];
          r.f32();
          const pitch = r.f32();
          const yaw = r.f32();
          r.bool();
          if (e && d === dimension) move(e, x, y, z, yaw, pitch);
        });
      });
    },
    level_chunk_cached(r) {
      out.chunks.push([tick, r.varint(), dimension]);
    },
  };

  let first = true;
  for (const name of Object.keys(meta.chunks)) {
    const r = new Reader(zip.read(name));
    if (r.i32() !== (0xd780e884 | 0)) throw new Error(`${name} は Flashback の録画ではありません`);
    const names = r.list(() => r.str().replace(/^flashback:action\//, ""));
    const snapshot = r.i32();
    // 2 つ目からの先頭の状態は、途中から再生するためのもので、続けて読むなら要らない
    if (!first) r.o += snapshot;
    first = false;
    while (r.left > 0) {
      const action = names[r.varint()]!;
      const body = r.bytes(r.i32());
      actions[action]?.(new Reader(body));
    }
  }
  out.ticks = tick;
  for (const p of out.players.values()) if (p.open !== null) p.on.push([p.open, tick + 1]);
  for (const d of [...out.drops, ...out.falls]) d.t1 = Math.min(d.t1, tick);
  return { ...out, describe };
}
