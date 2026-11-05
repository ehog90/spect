/**
 * Remove accents and diacritics from a string
 */
export function deburr(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Get unique elements from an array
 */
export function uniq<T>(array: T[]): T[] {
  return [...new Set(array)];
}

/**
 * Split array into chunks of specified size
 */
export function chunk<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}
