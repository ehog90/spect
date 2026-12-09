import {
  difference,
  differenceBy,
  intersection,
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

export async function forEachWithConcurrency<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      await fn(item);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, worker),
  );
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
