// Flashback (https://modrinth.com/mod/flashback) の録画を読み、プレイヤーの動き・持ち物・チャット・ブロックの変化を取り出す
import { Reader, Zip } from "./buffer.mjs";
import { properties, readStack } from "./item.mjs";

/** 文字の部品 (NBT) を装飾なしの文字にする */
export function plain(c) {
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
const skipLpVec3 = (r) => {
  const a = r.u8();
  if (a === 0) return;
  r.bytes(5);
  if (a & 4) r.varint();
};

/**
 * @param {string} file 録画の zip
 * @param {(version: string) => { packets: Record<string, number>, configuration: Record<string, number>, entities: string[], components: string[], items: string[] }} loadIds
 */
export function readFlashback(file, loadIds) {
  const zip = new Zip(file);
  const meta = zip.json("metadata.json");
  const pv = meta.protocol_version;
  const ids = loadIds(meta.version_string);
  const packetName = [];
  for (const [k, v] of Object.entries(ids.packets)) packetName[v] = k;
  const registryPacket = ids.configuration.registry_data;
  const redstoneBlock = ids.items.indexOf("redstone_block");

  const out = {
    zip,
    meta,
    pv,
    ids,
    ticks: 0,
    /** @type {Map<string, {uuid: string, name: string, textures?: string, local: boolean}>} */
    profiles: new Map(),
    /** プレイヤーごとの記録。pos は [tick, x, y, z, yaw, pitch]、on は見えていた区間 */
    players: new Map(),
    /** [tick, 本文の NBT, 話した人] */
    chat: [],
    /** [tick, 番号, 次元] キャッシュされたチャンク。Buffer のものもある */
    chunks: [],
    /** [tick, x, y, z, 状態, 次元] */
    blocks: [],
    /** 額縁の絵: entity id → {x,y,z,facing,item,rotation,dimension} */
    frames: new Map(),
    /** 落ちているアイテム */
    drops: [],
    /** 地図の番号 → 128x128 の色番号 */
    maps: new Map(),
    /** @type {{name: string, data: any}[]} バイオームの一覧 (番号順) */
    biomes: [],
    dimensions: [],
    warnings: new Map(),
  };
  const warn = (m) => out.warnings.set(m, (out.warnings.get(m) ?? 0) + 1);

  let tick = 0;
  let dimension = "";
  /** @type {Map<number, any>} */
  const entities = new Map();
  let localId = -1;

  const player = (uuid) => {
    let p = out.players.get(uuid);
    if (!p) out.players.set(uuid, (p = { uuid, pos: [], on: [], head: [], pose: [], sit: [], open: null }));
    return p;
  };
  const push = (list, value) => {
    if (list.length === 0 || list.at(-1)[1] !== value) list.push([tick, value]);
  };
  const stand = (e) => {
    e.vehicle = undefined;
    push(e.player.sit, 0);
  };
  const remove = (id) => {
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
  };
  const move = (e, x, y, z, yaw, pitch) => {
    if (e.player) e.player.pos.push([tick, x, y, z, yaw, pitch, dimension]);
    if (e.drop) e.drop.p.push([tick, x, y, z]);
  };
  const add = (id, uuid, type, x, y, z, data) => {
    remove(id);
    const e = { id, uuid, type };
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
    } else if (type === "item_frame" || type === "glow_item_frame") {
      e.frame = { x, y, z, facing: data, item: undefined, rotation: 0, glow: type !== "item_frame", dimension };
      out.frames.set(`${dimension},${x},${y},${z},${data}`, e.frame);
    }
  };

  const stack = (r) => readStack(r, pv, ids.components);
  /** エンティティの状態。必要なのは姿勢・アイテム・額縁の向きだけなので、そこまで読む */
  const metadata = (e, r) => {
    for (;;) {
      const index = r.u8();
      if (index === 255) return;
      if (e.player && index > 6) return;
      const type = r.varint();
      let v;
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
      else return;
      if (index === 6 && e.player) push(e.player.pose, v);
      if (type === 7 && e.drop) e.drop.item = v ?? e.drop.item;
      if (type === 7 && e.frame && index >= 8) e.frame.item = v;
      if (type === 1 && e.frame && index >= 9) e.frame.rotation = v;
      if (type === 12 && e.frame) e.frame.facing = v;
    }
  };

  const packets = {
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
      const type = ids.entities[r.varint()];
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
      if (e && (e.player || e.drop || e.frame)) metadata(e, r);
    },
    set_equipment(r) {
      const e = entities.get(r.varint());
      if (!e?.player) return;
      const from = r.o;
      try {
        for (;;) {
          const slot = r.u8();
          const item = stack(r);
          if ((slot & 127) === 5) push(e.player.head, item ? describe(item) : "");
          if (slot < 128) return;
        }
      } catch (error) {
        warn(`装備: ${error.message}`);
        // 途中の道具が読めなくても、頭は最後に来るので末尾がレッドストーンブロックかは分かる
        const tail = r.b.subarray(from);
        const n = Buffer.from([5, 1, (redstoneBlock & 127) | 128, redstoneBlock >> 7, 0, 0]);
        if (tail.subarray(-n.length).equals(n)) push(e.player.head, JSON.stringify({ id: "redstone_block" }));
        else if (tail.subarray(-2).equals(Buffer.from([5, 0]))) push(e.player.head, "");
      }
    },
    set_passengers(r) {
      const vehicle = r.varint();
      const riders = new Set(r.list(() => r.varint()));
      // 知らないものに乗ったという知らせは、ゲームと同じように無視する
      if (!entities.has(vehicle)) return warn("知らないものに乗った");
      for (const [id, e] of entities) {
        if (!e.player) continue;
        if (riders.has(id)) {
          e.vehicle = vehicle;
          push(e.player.sit, 1);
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
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) map[(y + j) * 128 + x + i] = data[j * w + i];
    },
  };
  /** 頭のアイテムを比べやすい文字にする */
  const describe = (item) =>
    JSON.stringify({
      id: ids.items[item.id],
      label: plain(item.components.custom_name ?? item.components.item_name) || undefined,
      profile: item.components.profile?.properties?.find((p) => p.name === "textures")?.value,
    });
  out.describe = describe;

  const actions = {
    next_tick() {
      tick++;
    },
    game_packet(r) {
      const name = packetName[r.varint()];
      const f = packets[name];
      if (!f) return;
      try {
        f(r);
      } catch (error) {
        warn(`${name}: ${error.message}`);
      }
    },
    configuration_packet(r) {
      if (r.varint() !== registryPacket) return;
      if (r.str() !== "minecraft:worldgen/biome") return;
      out.biomes = r.list(() => ({ name: r.str().replace("minecraft:", ""), data: r.opt(() => r.nbt()) }));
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
      const action = names[r.varint()];
      const body = r.bytes(r.i32());
      actions[action]?.(new Reader(body));
    }
  }
  out.ticks = tick;
  for (const p of out.players.values()) if (p.open !== null) p.on.push([p.open, tick + 1]);
  for (const d of out.drops) d.t1 = Math.min(d.t1, tick);
  return out;
}
