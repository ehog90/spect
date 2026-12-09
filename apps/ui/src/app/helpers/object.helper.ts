export type Stringber = string | number;

export function zipToObject(keyValues: Stringber[], values: Stringber[]) {
   const smallestLength = Math.min(keyValues.length, values.length);
   const result = {};
   for (let i = 0; i < smallestLength; ++i) {
      result[keyValues[i]] = values[i];
   }
   return values;
}
