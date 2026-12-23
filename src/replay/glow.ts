// プレイヤーの発光表示。ゲームの発光エフェクトと同じように、形だけを別に描いてから、
// そのまわりの枠を画面のいちばん上に重ねるので、壁の向こうにいても見える
import * as THREE from "three";
import { centroid } from "./player.ts";

/** 形だけを描くときの層。ほかのものはこの層にいないので描かれない */
const LAYER = 1;
/** 枠の太さ (CSS の px) */
const WIDTH = 2;

/** 赤の成分にふつうの人の形、緑の成分に鬼の形を描く。重なっても、それぞれの形が残る */
const NORMAL = new THREE.Color(1, 0, 0);
const ONI = new THREE.Color(0, 1, 0);

/** 元の見た目の、透けているところだけを残して、1 色で塗る */
const silhouette = (source: THREE.MeshBasicMaterial, color: THREE.Color) => {
  const m = source.clone();
  m.color = color;
  m.fog = false;
  m.depthTest = m.depthWrite = false;
  m.blending = THREE.AdditiveBlending;
  m.onBeforeCompile = (shader) => {
    centroid(shader);
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", "gl_FragColor = vec4( diffuse, 1.0 );");
  };
  m.customProgramCacheKey = () => "glow";
  return m;
};

export class Glow {
  readonly #target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, samples: 4 });
  readonly #materials = new WeakMap<THREE.Material, { normal: THREE.Material; oni: THREE.Material }>();
  readonly #size = new THREE.Vector2();
  readonly #outline = new THREE.ShaderMaterial({
    uniforms: { mask: { value: this.#target.texture }, radius: { value: new THREE.Vector2() } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D mask;
      uniform vec2 radius;
      varying vec2 at;
      void main() {
        vec2 near = vec2(0.0);
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.7853982;
          near = max(near, texture2D(mask, at + vec2(cos(a), sin(a)) * radius).rg);
          near = max(near, texture2D(mask, at + vec2(cos(a + 0.3926991), sin(a + 0.3926991)) * radius * 0.5).rg);
        }
        vec2 edge = clamp(near - texture2D(mask, at).rg, 0.0, 1.0);
        float normal = edge.r * (1.0 - edge.g);
        gl_FragColor = vec4(vec3(1.0) * normal + vec3(1.0, 0.13, 0.16) * edge.g, normal + edge.g);
      }`,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  readonly #screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.#outline);
  readonly #screenCamera = new THREE.OrthographicCamera();

  constructor() {
    this.#screen.frustumCulled = false;
  }

  /** 描き終わった画面の上に、枠を重ねる */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, people: readonly { model: THREE.Object3D; oni: boolean }[]) {
    const size = renderer.getDrawingBufferSize(this.#size);
    if (this.#target.width !== size.x || this.#target.height !== size.y) this.#target.setSize(size.x, size.y);
    const r = WIDTH * renderer.getPixelRatio();
    this.#outline.uniforms.radius!.value.set(r / size.x, r / size.y);

    const swapped: [THREE.Mesh, THREE.Material][] = [];
    for (const { model, oni } of people) {
      model.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshBasicMaterial)) return;
        const source = o.material;
        let pair = this.#materials.get(source);
        if (!pair) this.#materials.set(source, (pair = { normal: silhouette(source, NORMAL), oni: silhouette(source, ONI) }));
        swapped.push([o, source]);
        o.material = oni ? pair.oni : pair.normal;
        o.layers.enable(LAYER);
      });
    }
    const { background } = scene;
    scene.background = null;
    camera.layers.set(LAYER);
    renderer.setRenderTarget(this.#target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    camera.layers.set(0);
    scene.background = background;
    for (const [mesh, material] of swapped) mesh.material = material;

    renderer.autoClear = false;
    renderer.render(this.#screen, this.#screenCamera);
    renderer.autoClear = true;
  }
}
