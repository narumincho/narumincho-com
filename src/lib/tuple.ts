// 長さの決まった配列 (座標など) を、長さの型を保ったまま作り直す。Array の map は、結果の長さを忘れてしまう

export const map2 = <T, R>([a, b]: readonly [T, T], f: (value: T, index: number) => R): [R, R] => [f(a, 0), f(b, 1)];

export const map3 = <T, R>([a, b, c]: readonly [T, T, T], f: (value: T, index: number) => R): [R, R, R] => [f(a, 0), f(b, 1), f(c, 2)];
