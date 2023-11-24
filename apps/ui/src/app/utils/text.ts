export function takeChars(str: string, n: number) {
   if (str.length < n) {
      return str;
   }
   return str.substr(0, n) + '…';
}

export function countLines(str: string): number {
   return (str.match(/\n/g) || '').length + 1;
}

export function parenthesis(val: unknown): string {
   if (!val) {
      return '';
   }
   return `(${val})`;
}
