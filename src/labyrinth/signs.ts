// 看板の文字。1 枚の画像にまとめて描き、板のすぐ前に貼る
import * as THREE from "three";
import type { Sign } from "./data.ts";

/** 1 枚分の大きさ [px]。看板は幅 1 ブロック、高さ 0.5 ブロック */
const WIDTH = 256;
const HEIGHT = 128;
const PER = 8;
/** 1 行の高さ。ゲームでは 1 ブロックが 96 で、1 行が 10 */
const LINE = (WIDTH * 10) / 96;
const COLORS: Readonly<Record<string, string>> = { black: "#000", white: "#fff" };

export const makeSigns = (signs: ReadonlyArray<Sign>, clip: THREE.Plane): THREE.Mesh => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * PER;
  canvas.height = HEIGHT * Math.ceil(signs.length / PER);
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("看板の文字を描けません");
  pen.font = `${LINE * 0.84}px sans-serif`;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  const [p, u]: [number[], number[]] = [[], []];
  for (const [n, [x, y, z, yaw, color, lines]] of signs.entries()) {
    const [left, top] = [(n % PER) * WIDTH, Math.floor(n / PER) * HEIGHT];
    pen.fillStyle = COLORS[color] ?? color;
    lines.forEach((line, i) => pen.fillText(line, left + WIDTH / 2, top + HEIGHT / 2 + (i - 1.5) * LINE, WIDTH * 0.94));
    const a = (yaw * Math.PI) / 180;
    const [rx, rz] = [Math.cos(a) / 2, Math.sin(a) / 2];
    for (const [r, h] of [[-1, 1], [-1, -1], [1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
      p.push(x + rx * r, y + h / 4, z + rz * r);
      u.push((left + ((r + 1) / 2) * WIDTH) / canvas.width, 1 - (top + ((1 - h) / 2) * HEIGHT) / canvas.height);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2));
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, clippingPlanes: [clip] }));
  // ガラスや水より後に描く
  mesh.renderOrder = 3;
  return mesh;
};
