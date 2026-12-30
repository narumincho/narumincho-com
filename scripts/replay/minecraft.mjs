// 手元の Minecraft (Modrinth App のもの) から、番号の表・ブロックのモデル・テクスチャ・日本語の名前を取り出す
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Zip } from "./buffer.mjs";

const APP_DATA = process.platform === "win32" ? (process.env.APPDATA ?? path.join(os.homedir(), "AppData/Roaming")) : path.join(os.homedir(), "Library/Application Support");
const META = process.env.MINECRAFT_META ?? path.join(APP_DATA, "ModrinthApp/meta");

/** 通信の番号もブロックも同じ版。手元に無いときに代わりに使う */
const SAME = { "1.21": "1.21.1" };

const findVersion = (version) => {
  const dir = path.join(META, "versions");
  const names = fs.readdirSync(dir).filter((n) => n === version || n.startsWith(`${version}-`));
  const name = names.find((n) => !n.includes("rc") && fs.existsSync(path.join(dir, n, `${n}.jar`)));
  if (!name && SAME[version]) return findVersion(SAME[version]);
  if (!name) throw new Error(`Minecraft ${version} が ${dir} にありません`);
  return { jar: path.join(dir, name, `${name}.jar`), json: JSON.parse(fs.readFileSync(path.join(dir, name, `${name}.json`), "utf8")) };
};

const findJava = (major) => {
  const dir = path.join(META, "java_versions");
  const name = fs.readdirSync(dir).find((n) => n.startsWith(`zulu${major}.`));
  const find = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        const r = find(p);
        if (r) return r;
      } else if ((e.name === "java" || e.name === "java.exe") && path.basename(d) === "bin") return p;
    }
    return undefined;
  };
  const java = name && find(path.join(dir, name));
  if (!java) throw new Error(`Java ${major} が ${dir} にありません`);
  return java;
};

/** Minecraft に付いている書き出し機能で、ブロックやパケットの番号の表を作る (一度作ったら使い回す) */
const reports = (version, cache) => {
  const out = path.join(cache, "reports", version);
  if (!fs.existsSync(path.join(out, "reports/packets.json"))) {
    const { jar, json } = findVersion(version);
    const libs = json.libraries.flatMap((l) => {
      const [group, name, v, classifier] = l.name.split(":");
      const file = l.downloads?.artifact?.path ??
        `${group.replaceAll(".", "/")}/${name}/${v}/${name}-${v}${classifier ? `-${classifier}` : ""}.jar`;
      const p = path.join(META, "libraries", file);
      return fs.existsSync(p) ? [p] : [];
    });
    fs.mkdirSync(out, { recursive: true });
    const java = findJava(version.startsWith("1.") ? 21 : 25);
    execFileSync(java, ["-cp", [jar, ...libs].join(path.delimiter), "net.minecraft.data.Main", "--reports", "--output", out], { cwd: out, stdio: "ignore" });
  }
  const read = (n) => JSON.parse(fs.readFileSync(path.join(out, "reports", n), "utf8"));
  return { packets: read("packets.json"), registries: read("registries.json"), blocks: read("blocks.json") };
};

const strip = (s) => s.replace(/^minecraft:/, "");

/** 番号の表だけ。モデルやテクスチャが要らないとき */
export const loadIds = (version, cache) => idsOf(reports(version, cache));
function idsOf(r) {
  const protocol = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [strip(k), v.protocol_id]));
  const registry = (name) => {
    const list = [];
    for (const [k, v] of Object.entries(r.registries[`minecraft:${name}`].entries)) list[v.protocol_id] = strip(k);
    return list;
  };
  return {
    packets: protocol(r.packets.play.clientbound),
    configuration: protocol(r.packets.configuration.clientbound),
    entities: registry("entity_type"),
    components: registry("data_component_type"),
    items: registry("item"),
    blockEntities: registry("block_entity_type"),
    potions: registry("potion"),
    sounds: registry("sound_event"),
  };
}

export function loadMinecraft(version, cache) {
  const r = reports(version, cache);
  /** @type {{name: string, props: Record<string, string>}[]} */
  const states = [];
  for (const [name, b] of Object.entries(r.blocks)) {
    for (const s of b.states) states[s.id] = { name: strip(name), props: s.properties ?? {} };
  }
  const { jar, json } = findVersion(version);
  const zip = new Zip(jar);
  const index = JSON.parse(fs.readFileSync(path.join(META, "assets/indexes", `${json.assetIndex.id}.json`), "utf8"));
  const hash = index.objects["minecraft/lang/ja_jp.json"].hash;
  const lang = JSON.parse(fs.readFileSync(path.join(META, "assets/objects", hash.slice(0, 2), hash), "utf8"));
  return {
    ids: idsOf(r),
    states,
    lang,
    asset: {
      has: (p) => zip.has(`assets/minecraft/${p}`),
      read: (p) => zip.read(`assets/minecraft/${p}`),
      json: (p) => zip.json(`assets/minecraft/${p}`),
    },
  };
}

/** スキンやマントの画像の番号 (texture の URL の最後)。手で作られた頭には、JSON として正しくないものもある */
const textureHash = (textures, kind) =>
  Buffer.from(textures, "base64").toString("utf8")
    .match(new RegExp(`${kind}"?\\s*:\\s*\\{[^}]*?https?://textures\\.minecraft\\.net/texture/([0-9a-f]{20,64})`))?.[1];
export const skinHash = (textures) => textureHash(textures, "SKIN");

/** 一度取ったものは cache に残して使い、なければ Mojang の配布元から取る */
async function loadTexture(hash, cache) {
  const file = path.join(cache, "skins", `${hash}.png`);
  if (!fs.existsSync(file)) {
    const res = await fetch(`https://textures.minecraft.net/texture/${hash}`);
    if (!res.ok) return undefined;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}`;
    fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
    fs.renameSync(tmp, file);
  }
  return fs.readFileSync(file);
}

/** スキンの画像 */
export async function loadSkin(textures, cache) {
  const hash = skinHash(textures);
  const png = hash && (await loadTexture(hash, cache));
  if (!png) return undefined;
  return { png, slim: /"model"\s*:\s*"slim"/.test(Buffer.from(textures, "base64").toString("utf8")), hash };
}

/** マントの画像。マントを持っていない人は undefined */
export async function loadCape(textures, cache) {
  const hash = textureHash(textures, "CAPE");
  const png = hash && (await loadTexture(hash, cache));
  return png ? { png, hash } : undefined;
}
