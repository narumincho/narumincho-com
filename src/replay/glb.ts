// 地形を glTF (.glb) のファイルにする。座標はゲームと同じ (1 が 1 ブロック)
import * as THREE from "three";
import { t } from "./words.ts";
import type { World } from "./world.ts";

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

const png = (image: unknown) =>
  new Promise<Uint8Array>((resolve, reject) => {
    if (!(image instanceof HTMLImageElement)) throw new Error("テクスチャの画像がありません");
    const c = document.createElement("canvas");
    c.width = image.width;
    c.height = image.height;
    c.getContext("2d")!.drawImage(image, 0, 0);
    c.toBlob(async (b) => (b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error(t("画像を書き出せません", "The images could not be exported", "Ne eblis eksporti la bildojn")))), "image/png");
  });

/** radius: カメラのまわりのブロック数。0 ならすべて */
export async function exportGLB(world: World, camera: THREE.PerspectiveCamera, origin: ReadonlyArray<number>, radius: number, title: string): Promise<Blob> {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const views: object[] = [];
  let offset = 0;
  const view = (bytes: Uint8Array, target?: number) => {
    const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
    padded.set(bytes);
    chunks.push(padded);
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) });
    offset += padded.length;
    return views.length - 1;
  };
  const accessors: object[] = [];
  const bytesOf = (a: Float32Array | Uint32Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const images = [view(await png(world.atlas.image)), view(await png(world.flow.image))];
  const maps = world.mapMaterial?.map?.image;
  if (maps) images.push(view(await png(maps)));

  const groups: ReadonlyArray<[string, THREE.Material | undefined, number, object]> = [
    ["blocks", world.solid, 0, { alphaMode: "MASK", alphaCutoff: 0.5 }],
    ["glass", world.glass, 0, { alphaMode: "BLEND" }],
    ["water", world.water, 0, { alphaMode: "BLEND" }],
    ["flowing_water", world.waterFlow, 1, { alphaMode: "BLEND" }],
    ["flowing_lava", world.lavaFlow, 1, { alphaMode: "MASK", alphaCutoff: 0.5 }],
    ["maps", maps ? world.mapMaterial : undefined, 2, { alphaMode: "MASK", alphaCutoff: 0.5 }],
  ];
  const primitives: object[] = [];
  const materials: object[] = [];
  for (const [name, material, texture, alpha] of groups) {
    if (!material) continue;
    const [pos, col, uv, index]: [number[], number[], number[], number[]] = [[], [], [], []];
    const known = new Map<string, number>();
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const m of world.group.children) {
      if (!(m instanceof THREE.Mesh) || m.material !== material) continue;
      const g: THREE.BufferGeometry = m.geometry;
      const [P, C, U] = [g.getAttribute("position"), g.getAttribute("color"), g.getAttribute("uv")];
      for (let i = 0; i < P.count; i += 3) {
        const cx = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3 - camera.position.x;
        const cz = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3 - camera.position.z;
        if (radius > 0 && cx * cx + cz * cz > radius * radius) continue;
        for (let j = i; j < i + 3; j++) {
          const v = [P.getX(j) + origin[0]!, P.getY(j) + origin[1]!, P.getZ(j) + origin[2]!, C.getX(j), C.getY(j), C.getZ(j), U.getX(j), 1 - U.getY(j)];
          const key = v.map((n) => Math.round(n * 1e4)).join();
          let id = known.get(key);
          if (id === undefined) {
            id = known.size;
            known.set(key, id);
            pos.push(v[0]!, v[1]!, v[2]!);
            col.push(linear(v[3]!), linear(v[4]!), linear(v[5]!));
            uv.push(v[6]!, v[7]!);
            for (let k = 0; k < 3; k++) {
              min[k] = Math.min(min[k]!, Math.fround(v[k]!));
              max[k] = Math.max(max[k]!, Math.fround(v[k]!));
            }
          }
          index.push(id);
        }
      }
    }
    if (index.length === 0) continue;
    const attribute = (data: ReadonlyArray<number>, type: string, extra = {}) => {
      accessors.push({ bufferView: view(bytesOf(new Float32Array(data)), 34962), componentType: 5126, count: known.size, type, ...extra });
      return accessors.length - 1;
    };
    const attributes = { POSITION: attribute(pos, "VEC3", { min, max }), COLOR_0: attribute(col, "VEC3"), TEXCOORD_0: attribute(uv, "VEC2") };
    accessors.push({ bufferView: view(bytesOf(new Uint32Array(index)), 34963), componentType: 5125, count: index.length, type: "SCALAR" });
    primitives.push({ attributes, indices: accessors.length - 1, material: materials.length });
    materials.push({
      name,
      pbrMetallicRoughness: { baseColorTexture: { index: texture }, metallicFactor: 0, roughnessFactor: 1 },
      doubleSided: true,
      extensions: { KHR_materials_unlit: {} },
      ...alpha,
    });
  }
  if (primitives.length === 0) throw new Error(t("この範囲には地形がありません", "There is no terrain in this area", "En ĉi tiu areo ne estas tereno"));
  const q = camera.quaternion;
  const json = new TextEncoder().encode(
    JSON.stringify({
      asset: { version: "2.0", generator: title },
      extensionsUsed: ["KHR_materials_unlit"],
      scene: 0,
      scenes: [{ nodes: [0, 1] }],
      nodes: [
        { name: "terrain", mesh: 0 },
        { name: "camera", camera: 0, translation: camera.position.toArray().map((v, i) => v + origin[i]!), rotation: [q.x, q.y, q.z, q.w] },
      ],
      cameras: [{ type: "perspective", perspective: { yfov: (camera.fov * Math.PI) / 180, aspectRatio: 16 / 9, znear: 0.05, zfar: 600 } }],
      meshes: [{ primitives }],
      samplers: [{ magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }],
      images: images.map((bufferView) => ({ bufferView, mimeType: "image/png" })),
      textures: images.map((_, source) => ({ sampler: 0, source })),
      materials,
      accessors,
      bufferViews: views,
      buffers: [{ byteLength: offset }],
    }),
  );
  const text = new Uint8Array(Math.ceil(json.length / 4) * 4).fill(0x20);
  text.set(json);
  const head = new DataView(new ArrayBuffer(20));
  head.setUint32(0, 0x46546c67, true);
  head.setUint32(4, 2, true);
  head.setUint32(8, 28 + text.length + offset, true);
  head.setUint32(12, text.length, true);
  head.setUint32(16, 0x4e4f534a, true);
  const bin = new DataView(new ArrayBuffer(8));
  bin.setUint32(0, offset, true);
  bin.setUint32(4, 0x004e4942, true);
  return new Blob([head.buffer, text, bin.buffer, ...chunks], { type: "model/gltf-binary" });
}
