// 落ちていくブロック (ドミノ倒し)。同時に 2000 個以上落ちるので、種類ごとにまとめて描く
import * as THREE from "three";
import type { ReplayData } from "./data.ts";
import type { World } from "./world.ts";

type Fall = NonNullable<ReplayData["falls"]>[number];

/** 落ち始めてから age [tick] たったときの高さ */
export const heightAt = (fall: Fall, age: number): number => {
  // [種類, x, z, 落ち始め, 長さ] の後ろに、[tick, 高さ] が並ぶ
  let k = 5;
  while (k + 2 < fall.length && fall[k + 2]! <= age) k += 2;
  const [t0, y0, t1, y1] = [fall[k]!, fall[k + 1]!, fall[k + 2], fall[k + 3]];
  if (t1 === undefined || y1 === undefined || age <= t0) return y0;
  return y0 + ((y1 - y0) * (age - t0)) / (t1 - t0);
};

export class Falls {
  readonly group = new THREE.Group();
  readonly #kinds: { mesh: THREE.InstancedMesh; falls: ReadonlyArray<Fall> }[] = [];

  constructor(data: ReplayData, world: World) {
    const kinds = Map.groupBy(data.falls ?? [], (f) => f[0]!);
    for (const [kind, falls] of kinds) {
      const tiles = data.palette[kind]?.tx;
      if (!tiles) continue;
      const mesh = new THREE.InstancedMesh(world.cube(tiles), world.solid, falls.length);
      mesh.count = 0;
      // 広い範囲に散らばるので、画面の外かどうかは調べない
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.#kinds.push({ mesh, falls });
    }
  }

  sync(t: number) {
    const place = new THREE.Matrix4();
    for (const { mesh, falls } of this.#kinds) {
      let n = 0;
      for (const f of falls) {
        const age = t - f[3]!;
        if (age < 0 || age >= f[4]!) continue;
        mesh.setMatrixAt(n++, place.makeTranslation(f[1]!, heightAt(f, age), f[2]!));
      }
      if (n > 0 || mesh.count > 0) mesh.instanceMatrix.needsUpdate = true;
      mesh.count = n;
    }
  }
}
