// 上を切り取ったときの、壁の切り口。塗っておかないと、壁の中が透けて下の階まで見えてしまう
import * as THREE from "three";
import type { World } from "../replay/world.ts";
import type { LabyrinthData } from "./data.ts";

/** 切り口の暗さ。床や壁と見分けられるようにする */
const SHADE = 0.42;

export class Caps {
  readonly mesh: THREE.Mesh;
  readonly #world: World;
  readonly #data: LabyrinthData;

  constructor(world: World, data: LabyrinthData) {
    this.#world = world;
    this.#data = data;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.mesh.frustumCulled = false;
  }

  /** height の高さで切ったときの切り口にする */
  cut(height: number) {
    const { palette, size: [nx, ny, nz] } = this.#data;
    const [p, c]: [number[], number[]] = [[], []];
    const y = Math.ceil(height) - 1;
    for (let z = 0; z < nz && y + 1 < ny; z++) {
      for (let x = 0; x < nx; x++) {
        const block = palette[this.#world.at(x, y, z)];
        // すぐ上が空いていれば、上の面がふつうに見えている
        if (block?.k !== "f" || (Number.isInteger(height) && palette[this.#world.at(x, y + 1, z)]?.k !== "f")) continue;
        const color = block.c.map((v) => (v / 255) * SHADE);
        for (const [dx, dz] of [[0, 1], [1, 1], [1, 0], [0, 1], [1, 0], [0, 0]] as const) {
          p.push(x + dx, height - 0.002, z + dz);
          c.push(...color);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
  }
}
