import { deburr } from 'lodash';

export function tokenizeKeywords(str: string): string[] {
  if (!str || !isString(str)) {
    return [];
  }
  return str
    .split(' ')
    .map((kw) => deburr(kw) as string)
    .map((kw) => kw.toLowerCase());
}

export function isString(str: unknown): str is string {
  return typeof str === 'string';
}
