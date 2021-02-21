import * as lodash from 'lodash';

export function tokenizeKeywords(str: string): string[] {
  if (!str) {
    return [];
  }
  return str
    .split(' ')
    .map((kw) => lodash.deburr(kw) as string)
    .map((kw) => kw.toLowerCase());
}
