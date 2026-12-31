// 地上絵の、額縁の中の絵。何ページにも出すので、ビルドで 1 度だけ取り出す
import { MUSEUM_FLOORS } from "../data/map-art-museum.ts";
import { museumPictures, museumVariants } from "./museum.ts";

/** カードに出す 1 枚 */
export const MUSEUM_PICTURES = museumPictures(MUSEUM_FLOORS);
/** 地上絵のページに出す絵 */
export const MUSEUM_VARIANTS = museumVariants(MUSEUM_FLOORS);
