import {
  difference,
  intersection,
  differenceBy,
  intersectionBy,
  ValueIteratee,
} from 'lodash';

export function arrayDiff<T>(
  first: T[],
  second: T[],
): { firstOnly: T[]; secondOnly: T[]; commonBoth: T[] } {
  const firstOnly = difference(first, second);
  const secondOnly = difference(second, first);
  const commonBoth = intersection(first, second);
  return { firstOnly, secondOnly, commonBoth };
}

export function arrayDiffBy<T>(
  first: T[],
  second: T[],
  fn: ValueIteratee<T>,
): { firstOnly: T[]; secondOnly: T[]; commonBoth: T[] } {
  const firstOnly = differenceBy(first, second, fn);
  const secondOnly = differenceBy(second, first, fn);
  const commonBoth = intersectionBy(first, second, fn);
  return { firstOnly, secondOnly, commonBoth };
}
