// 巨大迷宮のフロア。ページの一覧と、3D のフロアの切り替えで使う
import type { I18n } from "../i18n/lang.ts";

/** ゲームの中の座標と、向き (度。0 が南で、西まわり) */
type Spot = readonly [x: number, y: number, z: number, yaw: number];

export interface Floor {
  /** URL の ?floor= に使う */
  id: string;
  /** 「0F」のような短い名前 */
  short: string;
  name: string;
  /** そこで何をするか。答えは書かない */
  about: string;
  /** フロアのページで使う写真 */
  image?: string;
  /** 終盤なので、自分で開くまで見せない */
  late?: true;
  /** 3D で上を切り取る高さ */
  top: number;
  /** フロアの床の高さ。歩いているとき、いまのフロアを決めるのに使う */
  base: number;
  /** 見下ろすときの、見ている先 [x, z] と、そこからの距離 */
  view: readonly [x: number, z: number, distance: number];
  /** 歩き始めるところ */
  start: Spot;
}

/** 下から順 */
export const floorsIn = ({ t }: Pick<I18n, "t">): ReadonlyArray<Floor> => [
  {
    id: "-1", short: "B1", name: t("地底のマグマ橋", "Underground Lava Bridge", "Subtera Lafa Ponto"),
    about: t("マグマの上に架かる橋と、並んだ看板", "Bridges over lava, lined with signs", "Pontoj super lafo, kun vicoj da ŝildoj"),
    image: "/notion/1f3c13d4-be75-49e0-9958-ccaec42ddf13.webp", late: true, top: 12, base: 0, view: [32, 50, 64], start: [20.5, 8, 52.5, 200],
  },
  {
    id: "0", short: "0F", name: t("砂漠の遺跡", "Desert Ruins", "Dezertaj Ruinoj"),
    about: t("噴水のある砂岩の迷路", "A sandstone maze with a fountain", "Grejsoŝtona labirinto kun fontano"),
    image: "/notion/6da41969-4721-4ca1-b725-9151801c2cfb.webp", top: 66, base: 40, view: [34, 25, 66], start: [-3.5, 63, 48.5, 270],
  },
  {
    id: "1", short: "1F", name: t("草木生い茂る森", "Lush Forest", "Densa Arbaro"),
    about: t("木の上を跳び移って、道を探す", "Jump from tree to tree to find the way", "Saltu de arbo al arbo por trovi la vojon"),
    image: "/notion/e7a18cd6-0410-4794-aa29-d5eb1bd47bd0.webp", top: 74, base: 67, view: [35, 74, 66], start: [43.5, 69, 72.5, 30],
  },
  {
    id: "2", short: "2F", name: t("材木屋敷", "Timber Mansion", "Ligna Domego"),
    about: t("動物の部屋の問題と、ドアの迷路", "The animal room puzzle and a maze of doors", "La enigmo de la bestaj ĉambroj kaj labirinto de pordoj"),
    image: "/notion/efc14c7e-3685-485a-b712-61c2c7fdff79.webp", top: 79, base: 75, view: [36, 25, 62], start: [21.5, 76, 48.5, 345],
  },
  {
    id: "3", short: "3F", name: t("上森のアスレチック", "Kamimori Parkour", "Parkuro de Kamimori"),
    about: t("初級・中級・上級から選べるアスレチック", "Parkour with easy, medium and hard courses", "Parkuro kun facila, meza kaj malfacila vojoj"),
    image: "/notion/fe22dd5f-9b86-4e0e-85b1-04e5c33e6d3c.webp", top: 96, base: 89, view: [36, 78, 66], start: [21.5, 90, 82.5, 270],
  },
  {
    id: "4", short: "4F", name: t("水音響く神殿", "Temple of Echoing Water", "Templo de Eĥanta Akvo"),
    about: t("水の流れる神殿と、氷塊の数の問題", "A temple of running water and the ice block puzzle", "Templo kun fluanta akvo kaj la enigmo de la glaciblokoj"),
    image: "/notion/8af6ebba-d59f-4f70-968b-0e1c95c43d31.webp", top: 106, base: 100, view: [34, 52, 98], start: [51.5, 102, 78.5, 150],
  },
  {
    id: "5", short: "5F", name: t("空の庭園", "Sky Garden", "Ĉiela Ĝardeno"),
    about: t("ジャック・オー・ランタンが並ぶ芝生", "A lawn dotted with jack-o'-lanterns", "Gazono kun multaj kukurbolanternoj"),
    image: "/notion/cc6a7968-7d81-436d-a8bb-51893dba679a.webp", top: 126, base: 118, view: [32, 52, 98], start: [29.5, 121, 53.5, 30],
  },
  {
    id: "6", short: "6F", name: t("プリズマリンの迷宮", "Prismarine Labyrinth", "Prismarina Labirinto"),
    about: t("これまでの仕掛けが集まった、最後の迷宮", "The last maze, which brings all the earlier tricks together", "La lasta labirinto, kiu kunigas ĉiujn antaŭajn artifikojn"),
    image: "/notion/789c2e39-fd9f-43e5-a32a-42bc315a5cdd.webp", late: true, top: 141, base: 135, view: [34, 44, 86], start: [32.5, 137, 75.5, 90],
  },
  {
    id: "top", short: t("頂上", "Top", "Supro"), name: t("頂上", "The Top", "La Supro"),
    about: t("たくさんの宝が隠されているという", "Said to hide many treasures", "Laŭdire kaŝas multajn trezorojn"),
    late: true, top: 232, base: 150, view: [20, 48, 95], start: [25.5, 219, 53.5, 105],
  },
];
