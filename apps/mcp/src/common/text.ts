/** Lower-case, trimmed and without accents, so "Présház" and "preshaz" compare equal. */
export const fold = (text: string | null | undefined): string => {
  if (!text || text.trim().length === 0) {
    return '';
  }
  return text
    .trim()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .normalize('NFC')
    .toLowerCase();
};
