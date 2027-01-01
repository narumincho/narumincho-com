// 名札。壁に一部だけ隠れているときは、隠れているところも含めて全体を見せる。すっかり隠れている人の名札は出さない
import * as THREE from "three";

const HEIGHT = 0.42;

/** 文字の札 */
export const label = (text: string, back = "rgba(10,14,24,.72)") => {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  const font = '700 44px "Hiragino Sans", "Noto Sans JP", sans-serif';
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 28;
  c.height = 66;
  g.font = font;
  g.fillStyle = back;
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 14);
  g.fill();
  g.fillStyle = "#fff";
  g.textBaseline = "middle";
  g.fillText(text, 14, c.height / 2 + 2);
  const map = new THREE.CanvasTexture(c);
  map.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
  s.scale.set((c.width / c.height) * HEIGHT, HEIGHT, 1);
  s.center.set(0.5, 0);
  s.renderOrder = 10;
  return s;
};

/** 名札を描く場面。画面を分けているときは、画面ごとに見え方が違う */
export const scene = {
  /** 画面を描くたびに増やす */
  frame: 0,
  /** カットが替わるたびに増やす。前のカットでの見え方は使わない */
  cut: 0,
  pane: 0,
};

interface Sighting {
  query: WebGLQuery;
  waiting: boolean;
  /** 1 画素でも見えているか。まだ分からなければ undefined */
  seen?: boolean;
  frame: number;
  cut: number;
}

/** three.js は、WebGL 2 でしか動かない */
const contextOf = (renderer: THREE.WebGLRenderer): WebGL2RenderingContext => {
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) throw new Error("WebGL 2 が使えません");
  return gl;
};

/**
 * 見えないものを、手前のものに隠されながら描いて、見えた画素があったかを GPU に数えてもらう。
 * 結果は 1〜2 コマあとに分かる。返す関数は、いまの画面で見えているか
 */
const watch = (o: THREE.Mesh | THREE.Sprite) => {
  /** 分けた画面ごとの見え方 */
  const panes: Sighting[] = [];
  let counting: Sighting | undefined;
  o.renderOrder = 9;
  o.onBeforeRender = (renderer) => {
    const gl = contextOf(renderer);
    const s = (panes[scene.pane] ??= { query: gl.createQuery()!, waiting: false, frame: scene.frame, cut: scene.cut });
    // カットが替わったあとと、しばらく画面の外にいたあとは、数え直す
    if (s.cut !== scene.cut || scene.frame - s.frame > 1) s.seen = undefined;
    s.frame = scene.frame;
    if (s.waiting && gl.getQueryParameter(s.query, gl.QUERY_RESULT_AVAILABLE)) {
      s.waiting = false;
      const seen = gl.getQueryParameter(s.query, gl.QUERY_RESULT) > 0;
      if (s.cut === scene.cut) s.seen = seen;
    }
    if (s.waiting) return;
    s.cut = scene.cut;
    counting = s;
    gl.beginQuery(gl.ANY_SAMPLES_PASSED, s.query);
  };
  o.onAfterRender = (renderer) => {
    if (!counting) return;
    const gl = contextOf(renderer);
    gl.endQuery(gl.ANY_SAMPLES_PASSED);
    counting.waiting = true;
    counting = undefined;
  };
  return () => {
    const s = panes[scene.pane];
    return s?.seen === true && s.frame === scene.frame;
  };
};

const unseen = { colorWrite: false, depthWrite: false, transparent: true };
/** かぶとをかぶった頭がちょうど入る箱 */
const HEAD = new THREE.BoxGeometry(0.66, 0.66, 0.66);
const headMaterial = new THREE.MeshBasicMaterial(unseen);

export class NameTag {
  readonly group = new THREE.Group();
  readonly #tag: THREE.Sprite;
  readonly #area: THREE.Sprite;
  readonly #head: THREE.Mesh;
  readonly #ratio: number;
  /** 壁の向こうでも、いつも出す */
  always = false;

  constructor(text: string, back?: string) {
    this.#tag = label(text, back);
    this.#ratio = this.#tag.scale.x / this.#tag.scale.y;
    this.#area = new THREE.Sprite(new THREE.SpriteMaterial(unseen));
    this.#area.center.copy(this.#tag.center);
    // 低い天井に名札が埋まっていても、頭が見えていれば名札を出す
    this.#head = new THREE.Mesh(HEAD, headMaterial);
    const [area, head] = [watch(this.#area), watch(this.#head)];
    this.#tag.onBeforeRender = () => {
      // まだ分からないうちは、見えているところだけを描いておく
      this.#tag.material.depthTest = !this.always && !area() && !head();
    };
    this.group.add(this.#area, this.#head, this.#tag);
  }

  /** y と head: 名札の下の端と、頭のまんなかの高さ。size: 遠くからでも読めるように、離れたら大きくする */
  place(y: number, head: number, size: number) {
    for (const o of [this.#area, this.#tag]) {
      o.position.y = y;
      o.scale.set(this.#ratio * HEIGHT * size, HEIGHT * size, 1);
    }
    this.#head.position.y = head;
  }
}
