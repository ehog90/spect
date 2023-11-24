export function addUniq<T>(array: T[], item: T, fn?: (T) => boolean): T[] {
   if (!fn) {
      fn = (x) => x === item;
   }
   const newArray = array.filter((x) => !fn(x));
   return [...newArray, item];
}

export function remove<T>(array: T[], fn: (T) => boolean): T[] {
   return array.filter((x) => !fn(x));
}

export function findFirst<T>(array: T[], fn: (item: T) => boolean): T {
   return array.filter(fn)?.[0];
}
