// 場所の一覧の「地図」表示。サーバーの地図の画像の上に、場所の印を並べる。地図を出すときだけ読み込む
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { chijoeCount, oniCount, videoCount } from "../i18n/counts.ts";
import { i18n } from "../i18n/lang.ts";
import { MAP_ORIGIN, serverMapUrl } from "./server-map.ts";
import { type RouteLine, timeText } from "./sightseeing.ts";

export interface PlacePoint {
  name: string;
  href: string;
  image?: string;
  oni: number;
  chijoe: number;
  videos: number;
  x: number;
  y: number;
  z: number;
  zoom: number;
}

/** 動画で紹介した観光地 */
export interface RouteSight {
  /** 前編と後編で通しの番号 */
  no: number;
  name: string;
  x: number;
  z: number;
  /** 紹介が始まる時刻 (秒) */
  at: number;
  /** 動画をその時刻から開く URL */
  video: string;
  /** 場所のページ。あるときだけ */
  href?: string;
}

/** 観光地紹介の動画 1 本ぶんの順路 */
export interface PlacesRoute {
  name: string;
  lines: ReadonlyArray<RouteLine>;
  sights: ReadonlyArray<RouteSight>;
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

const counts = (p: PlacePoint) => [p.oni > 0 && oniCount(locale, p.oni), p.chijoe > 0 && chijoeCount(locale, p.chijoe), p.videos > 0 && videoCount(locale, p.videos)].filter(Boolean).join(t("・", ", ", ", "));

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

const sightPopupOf = (sight: RouteSight, route: PlacesRoute) => {
  const root = el("div", "mc-popup");
  root.append(el("strong", "mc-popup-name", sight.name));
  const link = (href: string, text: string) => {
    const a = el("a", "", text);
    a.href = href;
    root.append(a);
  };
  link(sight.video, `▶ ${route.name} ${timeText(sight.at)}`);
  if (sight.href) link(sight.href, `📍 ${t("場所のページ", "Page of this place", "Paĝo de la loko")}`);
  root.append(el("span", "", `${t("座標", "Coordinates", "Koordinatoj")} ${sight.x}, ${sight.z}`));
  link(serverMapUrl(sight), `🗺️ ${t("サーバーの地図で開く", "Open on the server map", "Malfermi sur la servila mapo")}`);
  return root;
};

/** 地図に置いた印。込み合うところでは、名前を隠し、さらに点にする */
interface Pin {
  marker: L.Marker;
  at: L.LatLng;
  element: HTMLElement;
  label: HTMLElement;
  width: number;
  /** 印の半径と、点にしたときの半径 */
  radius: number;
  dotRadius: number;
}

export const createPlacesMap = (container: HTMLElement, points: ReadonlyArray<PlacePoint>, routes: ReadonlyArray<PlacesRoute>) => {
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
  const bounds = L.latLngBounds([...points, ...routes.flatMap(({ sights }) => sights)].map((p) => toLatLng(p.x, p.z)));
  // 小さい画面で全体を入れると印がほとんど点になるので、最初は -2 までにして、引けば全体が見えるようにする
  // (位置を決めるまで印の要素は作られないので、印を足すより先に決める)
  map.setView(bounds.getCenter(), Math.max(-2, map.getBoundsZoom(bounds, false, L.point(60, 80))));
  map.setMaxBounds(bounds.pad(0.5));

  /** 重なったときに優先する順。観光地の番号は、場所の写真のあと */
  const pins: Pin[] = [...points]
    .sort((a, b) => b.oni - a.oni || b.chijoe - a.chijoe || b.videos - a.videos)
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
      return { marker, at, element, label, width: 0, radius: 19, dotRadius: 6 };
    });

  const sightMarkers = new Map<number, { marker: L.Marker; layer: L.LayerGroup }>();
  const layers = routes.map((route, i) => {
    const layer = L.layerGroup();
    const color = `mc-route-${i + 1}`;
    // 地図のどの色の上でも見えるように、濃い縁を付ける
    for (const className of ["mc-line-edge", `mc-line ${color}`]) {
      for (const { points: line, back } of route.lines) {
        L.polyline(
          line.map(([x, z]) => toLatLng(x, z)),
          { className: `${className}${back ? " is-back" : ""}`, interactive: false },
        ).addTo(layer);
      }
    }
    for (const sight of route.sights) {
      const element = el("div", `mc-pin mc-sight ${color}`);
      const label = el("span", "", sight.name);
      element.append(el("b", "", String(sight.no)), label);
      const at = toLatLng(sight.x, sight.z);
      const title = `${sight.no}. ${sight.name}`;
      const marker = L.marker(at, {
        icon: L.divIcon({ html: element, className: "mc-pin-anchor", iconSize: [0, 0] }),
        title,
        alt: title,
        zIndexOffset: -sight.no * 1000,
        riseOnHover: true,
        riseOffset: 200000,
      }).addTo(layer);
      marker.bindPopup(() => sightPopupOf(sight, route), { minWidth: 180, maxWidth: 240, offset: [0, -6] });
      marker.on("add", () => marker.getElement()!.setAttribute("aria-label", title));
      pins.push({ marker, at, element, label, width: 0, radius: 12, dotRadius: 5 });
      sightMarkers.set(sight.no, { marker, layer });
    }
    return layer.addTo(map);
  });
  L.control
    .layers(undefined, Object.fromEntries(routes.map(({ name }, i) => [`<i class="mc-route-key mc-route-${i + 1}"></i>${name}`, layers[i]!])), { collapsed: false })
    .addTo(map);

  /** 名前や写真が重ならないように、込み合うところは写真だけ、さらに込み合えば点だけにする */
  const arrange = () => {
    const placed: [number, number, number, number][] = [];
    const free = ([x0, y0, x1, y1]: [number, number, number, number]) => placed.every((b) => x1 <= b[0] || x0 >= b[2] || y1 <= b[1] || y0 >= b[3]);
    for (const pin of pins) {
      // 順路を隠しているあいだは、その観光地の印も無い
      if (!map.hasLayer(pin.marker)) continue;
      pin.element.classList.remove("is-photo", "is-dot");
      pin.width ||= pin.label.offsetWidth;
      const { radius, dotRadius } = pin;
      const { x, y } = map.latLngToLayerPoint(pin.at);
      const photo: [number, number, number, number] = [x - radius, y - radius, x + radius, y + radius];
      const name: [number, number, number, number] = [x - pin.width / 2 - 2, y + radius, x + pin.width / 2 + 2, y + radius + 22];
      if (!free(photo)) {
        pin.element.classList.add("is-dot");
        placed.push([x - dotRadius, y - dotRadius, x + dotRadius, y + dotRadius]);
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
  map.on("zoomend overlayadd overlayremove", update);
  update();
  return {
    /** 番号の観光地へ動かして、説明を開く */
    showSight: (no: number) => {
      const sight = sightMarkers.get(no);
      if (!sight) return;
      sight.layer.addTo(map);
      // 地図を隠しているあいだに画面の幅が変わっていても、真ん中に出す
      map.invalidateSize();
      map.setView(sight.marker.getLatLng(), Math.max(1, map.getZoom()));
      sight.marker.openPopup();
    },
  };
};
