// もりのパーティ! の観光地紹介の動画で巡った順路。/minecraft/places/ の地図に線と番号で出す。
// 座標は、動画の左上に出ている札から読んだもの。鉄道に乗ったところは、線路 (railway-tracks.ts) に沿わせる
import type { RailwaySection } from "./railway-tracks.ts";

/** 動画で紹介した観光地。名前の訳は src/i18n/names.json */
export interface SightStop {
  name: string;
  x: number;
  z: number;
  /** 紹介が始まる時刻 (秒) */
  at: number;
  /** minecraft-places.json の slug。場所のページがあるときだけ */
  place?: string;
  /** 動画で「観光ルートに入らなかった」と紹介した場所。印だけにして、線は引かない */
  offRoute?: true;
}

/** 通り道にあり、動画で札が出た地点。地図には印を出さず、線だけを通す */
export interface ViaStop {
  via: string;
  x: number;
  z: number;
}

/** 鉄道に乗った区間。前後の地点とは、まっすぐな線でつなぐ */
export interface RailStop {
  rail: RailwaySection;
  /** 逆向きに乗った */
  reverse?: true;
}

export type RouteStop =
  | ((SightStop | ViaStop) & {
      /** 前の地点から、引き返したり遠くへ飛んだりしている。線を点線にする */
      back?: true;
    })
  | RailStop;

export interface SightseeingRoute {
  /** YouTube の動画の ID */
  youtube: string;
  stops: ReadonlyArray<RouteStop>;
}

export const sightseeingRoutes: readonly [first: SightseeingRoute, second: SightseeingRoute] = [
  // 前編
  {
    youtube: "C0m7bQSy8eM",
    stops: [
      { name: "もりもと", x: -530, z: -80, at: 0, place: "morimoto" },
      { name: "もりもとノース校", x: -510, z: -250, at: 22 },
      { name: "水族館付きビル", x: -660, z: -460, at: 37 },
      { name: "雲丹ヶ丘水族館", x: -530, z: -650, at: 50 },
      { rail: "雲丹ヶ丘入口駅→ボスが住んでそうな塔の前" },
      { name: "ボスが住んでそうな塔", x: -440, z: -800, at: 74 },
      { rail: "ボスが住んでそうな塔の前→サンゴ礁前駅" },
      { name: "サンゴ礁前駅", x: 40, z: -1210, at: 118 },
      { rail: "サンゴ礁前駅→白河駅" },
      { name: "ボートレース場", x: 650, z: -1000, at: 164 },
      { via: "巨大なボートレース場", x: 1040, z: -1310 },
      // 動画に路線名は出ない。しばむら南区駅に東から着く路線は、どれもこの線路を通るので、そこだけを線路に沿わせた
      { rail: "巨大なボートレース場の西→しばむら南区駅" },
      { name: "しばむら", x: 170, z: -1990, at: 216 },
      { rail: "しばむら南区駅→うみもとうだい駅" },
      { name: "うみもとうだい", x: -460, z: -1370, at: 250 },
      { via: "鉱物コースター", x: -700, z: -1360 },
      { name: "NENE城", x: -720, z: -1460, at: 275 },
      { rail: "うみもとうだい駅→うみもと駅" },
      { name: "うみもと", x: -600, z: -1200, at: 300 },
      { name: "ゴジゴジ村", x: -770, z: -990, at: 318 },
      { via: "うみもとうだい駅", x: -559, z: -1372, back: true },
      { rail: "うみもとうだい駅→岩盤村の前" },
      { name: "岩盤村", x: -1060, z: -2050, at: 406 },
      { rail: "岩盤村の前→メチェリーの里の前" },
      { name: "メチェリーの里", x: -1700, z: -1900, at: 420 },
      { rail: "メチェリーの里の前→ルージュ王国" },
      { name: "ルージュ王国", x: -1400, z: -2600, at: 465, place: "rouge-kingdom" },
      { rail: "ルージュ王国→計算機の前" },
      { name: "計算機", x: -2430, z: -2600, at: 490 },
      { rail: "計算機の前→火花村の前" },
      { name: "火花村", x: -2250, z: -1820, at: 502 },
      { via: "ハロウィン建築イベント会場", x: -3500, z: -1300 },
      { via: "うみもと", x: -600, z: -1200, back: true },
      { name: "夢の国", x: -850, z: -1300, at: 520 },
      { name: "天空図書館", x: -1100, z: -800, at: 537 },
      { name: "天空城群", x: -1300, z: -680, at: 600 },
      { name: "西雲丹ヶ丘駅近くのビル群", x: -900, z: -700, at: 664 },
      { via: "もりもと", x: -530, z: -80, back: true },
      { rail: "もりもと駅→新フォレストピア 新町駅" },
      { name: "新フォレストピア 新町駅", x: 0, z: 100, at: 719 },
      { rail: "新フォレストピア 新町駅→新松島駅" },
      { rail: "新松島駅→天色城の前" },
      { name: "天色城", x: 700, z: 200, at: 769 },
      { rail: "新松島駅→天色城の前", reverse: true },
      { rail: "新フォレストピア 新町駅→新松島駅", reverse: true },
      { rail: "新フォレストピア 新町駅→森が丘駅" },
      { rail: "森が丘駅→狐目駅" },
      // 動画の札は -100, 500 だが、実際の場所から離れているので、minecraft-places.json の座標にしている
      { name: "きつねの里", x: 118, z: 545, at: 805, place: "kitsune-no-sato" },
      // ハイキングコースを歩いて、後編の始まりの神森へ
      { via: "神森", x: 80, z: 1000 },
    ],
  },
  // 後編
  {
    youtube: "gKvEyCuBEow",
    stops: [
      { name: "神森", x: 80, z: 1000, at: 19 },
      { via: "ドン・キホーテ", x: 90, z: 900 },
      { via: "Nyan Cat", x: 100, z: 850 },
      { via: "図書館", x: -140, z: 1111 },
      { via: "sousou1162の村人取引所", x: -120, z: 850 },
      { via: "エンチャント本ガチャ", x: 55, z: 710 },
      { via: "神森駅", x: 40, z: 1080 },
      { name: "神森神社", x: 360, z: 1000, at: 119, place: "kamimori-shrine" },
      { name: "超すごい温泉", x: 200, z: 2424, at: 185 },
      { rail: "超すごい温泉の近く→町湯駅" },
      { name: "町湯", x: 600, z: 2800, at: 223 },
      { via: "町湯十一階", x: 580, z: 2820 },
      { via: "町湯学院", x: 500, z: 2828 },
      { via: "町湯図書館", x: 750, z: 2828 },
      { via: "建設途中のビル", x: 370, z: 3000 },
      { via: "空中戦艦", x: 900, z: 2777 },
      { rail: "町湯駅→ザ・街" },
      { name: "ザ・街", x: 1600, z: 3600, at: 318 },
      // 動画に路線名は出ない。ザ街駅から紅島駅へは、町湯駅で乗りかえるのが近いので、そう推測した
      { rail: "町湯駅→ザ・街", reverse: true },
      { rail: "町湯駅→紅島" },
      { name: "紅島", x: 1100, z: 2500, at: 333 },
      { rail: "紅島→地上絵駅" },
      { name: "地上絵駅", x: 1111, z: 1900, at: 377 },
      { rail: "地上絵駅→臨海中央駅" },
      { rail: "臨海中央駅→紅森" },
      { name: "紅森", x: 700, z: 1400, at: 390 },
      { rail: "臨海中央駅→紅森", reverse: true },
      { name: "臨空城", x: 1280, z: 1500, at: 413 },
      { rail: "南向海駅→西海結川駅" },
      { name: "海結川", x: 2000, z: 1300, at: 430 },
      { via: "教会", x: 2000, z: 1200 },
      { rail: "海結川→吹規別駅" },
      { name: "吹規別駅", x: 2980, z: 1150, at: 502 },
      { rail: "吹規別駅→ひのまる拠点の前" },
      { name: "ひのまる拠点", x: 2980, z: 100, at: 525 },
      { rail: "ひのまる拠点の前→水雫駅" },
      { name: "水雫", x: 3800, z: 0, at: 566 },
      { via: "他力本願寺 総本山", x: 3800, z: 450 },
      { name: "ガルドュラ帝国", x: 4200, z: 0, at: 612 },
      // 動画に路線名は出ないが、水雫のほうからネイチャウド村駅へ行く路線は、水雫支線だけ
      { rail: "水雫駅→ネイチャウド村" },
      { name: "ネイチャウド村", x: 7900, z: 150, at: 653, place: "nature-wood-village" },
      { via: "秘湯", x: 7895, z: 160 },
      { via: "ネイチャウドカジノ", x: 7850, z: 210 },
      { name: "Unbekannt城下町", x: 2600, z: -150, at: 703, back: true },
      { rail: "Unbekannt城下町の近く→もりパめいろ" },
      { name: "もりパめいろ", x: 4900, z: 3377, at: 769, place: "hana-meiro" },
      { rail: "もりパめいろ→世界樹" },
      { name: "世界樹", x: 5100, z: 4000, at: 804 },
      { name: "十二・十二天体", x: 4980, z: 3750, at: 827, place: "juni-juni-tentai" },
      { via: "森が丘駅", x: -250, z: 350, back: true },
      { rail: "森が丘駅→新あつもり駅" },
      { via: "アラビアンナイト", x: -2000, z: 500 },
      { name: "あつもり", x: -1800, z: 500, at: 884 },
      { rail: "新あつもり駅→空島" },
      { name: "空島", x: -1000, z: 2222, at: 964 },
      { name: "競馬場", x: -5000, z: 500, at: 1000, place: "summer-market-2024-racecourse" },
      { name: "Amitonタウン", x: -9600, z: -2000, at: 1019 },
      { via: "展望塔", x: -9640, z: -1960 },
      { via: "開拓者の像", x: -9640, z: -2180 },
      { via: "円形レインボービーコン", x: -9600, z: -1777 },
      { name: "巨大迷宮", x: -9600, z: -1555, at: 1108, place: "giant-labyrinth-prismarine" },
      { name: "雪華郷", x: -5000, z: -8500, at: 1164 },
      { name: "La Kalkulilo", x: -2100, z: -900, at: 1200, offRoute: true },
    ],
  },
];
