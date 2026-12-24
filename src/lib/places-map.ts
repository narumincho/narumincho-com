// 場所の一覧の「地図」表示。サーバーの地図の画像の上に、場所の印を並べる。地図を開いたときだけ読み込む
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { chijoeCount, oniCount } from "../i18n/counts.ts";
import { i18n } from "../i18n/lang.ts";
import { MAP_ORIGIN, serverMapUrl } from "./server-map.ts";

export interface PlacePoint {
  name: string;
  href: string;
  image?: string;
  oni: number;
  chijoe: number;
  x: number;
  y: number;
  z: number;
  zoom: number;
}

const locale = i18n(location.pathname);
const { t } = locale;

/** 地図の画像は拡大率 3 で 1 ブロックが 1 ピクセル。そのとき座標がそのままピクセルになるように 8 で割る */
const toLatLng = (x: number, z: number) => L.latLng(-z / 8, x / 8);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

const counts = (p: PlacePoint) => [p.oni > 0 && oniCount(locale, p.oni), p.chijoe > 0 && chijoeCount(locale, p.chijoe)].filter(Boolean).join(t("・", ", ", ", "));

const popupOf = (p: PlacePoint) => {
  const root = el("div", "mc-popup");
  const main = el("a", "mc-popup-main");
  main.href = p.href;
  if (p.image) {
    const img = el("img");
    img.src = p.image;
    img.alt = "";
    main.append(img);
  }
  main.append(el("strong", "", p.name));
  const map = el("a", "mc-popup-map", `🗺️ ${t("サーバーの地図で開く", "Open on the server map", "Malfermi sur la servila mapo")}`);
  map.href = serverMapUrl(p);
  root.append(main);
  root.append(el("span", "", [counts(p), `${t("座標", "Coordinates", "Koordinatoj")} ${p.x}, ${p.z}`].filter(Boolean).join(" / ")));
  root.append(map);
  return root;
};

export const createPlacesMap = (container: HTMLElement, points: PlacePoint[]) => {
  const map = L.map(container, { crs: L.CRS.Simple, minZoom: -3, maxZoom: 5, zoomSnap: 1, maxBoundsViscosity: 0.8 });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');
  L.tileLayer(`${MAP_ORIGIN}tiles/minecraft_overworld/{z}/{x}_{y}.png`, {
    tileSize: 512,
    minNativeZoom: 0,
    maxNativeZoom: 3,
    minZoom: -3,
    maxZoom: 5,
    attribution: `<a href="${MAP_ORIGIN}">${t("もりのパーティ! の地図", "Morino Party! map", "Mapo de Morino Party!")}</a>`,
  }).addTo(map);
  const bounds = L.latLngBounds(points.map((p) => toLatLng(p.x, p.z)));
  // 小さい画面で全体を入れると印がほとんど点になるので、最初は -2 までにして、引けば全体が見えるようにする
  // (位置を決めるまで印の要素は作られないので、印を足すより先に決める)
  map.setView(bounds.getCenter(), Math.max(-2, map.getBoundsZoom(bounds, false, L.point(60, 80))));
  map.setMaxBounds(bounds.pad(0.5));

  /** 重なったときに優先する順 */
  const pins = [...points]
    .sort((a, b) => b.oni - a.oni || b.chijoe - a.chijoe)
    .map((point, i) => {
      const element = el("div", "mc-pin");
      if (point.image) {
        const img = el("img");
        img.src = point.image;
        img.alt = "";
        element.append(img);
      } else element.append(el("i", "", "📍"));
      const label = el("span", "", point.name);
      element.append(label);
      const at = toLatLng(point.x, point.z);
      const marker = L.marker(at, {
        icon: L.divIcon({ html: element, className: "mc-pin-anchor", iconSize: [0, 0] }),
        title: point.name,
        alt: point.name,
        zIndexOffset: (points.length - i) * 1000,
        riseOnHover: true,
        riseOffset: 100000,
      }).addTo(map);
      marker.bindPopup(() => popupOf(point), { minWidth: 200, maxWidth: 240, offset: [0, -12] });
      marker.getElement()!.setAttribute("aria-label", point.name);
      return { at, element, label, width: 0 };
    });

  /** 名前や写真が重ならないように、込み合うところは写真だけ、さらに込み合えば点だけにする */
  const arrange = () => {
    const placed: [number, number, number, number][] = [];
    const free = ([x0, y0, x1, y1]: [number, number, number, number]) => placed.every((b) => x1 <= b[0] || x0 >= b[2] || y1 <= b[1] || y0 >= b[3]);
    for (const pin of pins) {
      pin.element.className = "mc-pin";
      pin.width ||= pin.label.offsetWidth;
      const { x, y } = map.latLngToLayerPoint(pin.at);
      const photo: [number, number, number, number] = [x - 19, y - 19, x + 19, y + 19];
      const name: [number, number, number, number] = [x - pin.width / 2 - 2, y + 19, x + pin.width / 2 + 2, y + 41];
      if (!free(photo)) {
        pin.element.classList.add("is-dot");
        placed.push([x - 6, y - 6, x + 6, y + 6]);
        continue;
      }
      placed.push(photo);
      if (free(name)) placed.push(name);
      else pin.element.classList.add("is-photo");
    }
  };
  const update = () => {
    arrange();
    container.classList.toggle("is-close", map.getZoom() > 3);
  };
  map.on("zoomend", update);
  update();
  return map;
};
