/** The text that cannot name a place is stripped from a comment when the comments are read for places. */

/** Longest text kept per comment; a longer one is cut at a word and ends with an ellipsis. */
export const MAX_CLEAN_LENGTH = 1500;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  bdquo: '„',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  copy: '©',
  reg: '®',
  euro: '€',
  deg: '°',
};

/** Decodes the HTML entities (named, decimal and hexadecimal), like WebUtility.HtmlDecode for comment texts. */
export const htmlDecode = (text: string): string =>
  text.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);/g,
    (entity, body: string) => {
      if (body.startsWith('#x') || body.startsWith('#X')) {
        const code = Number.parseInt(body.slice(2), 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
      }
      if (body.startsWith('#')) {
        const code = Number.parseInt(body.slice(1), 10);
        return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
      }
      return NAMED_ENTITIES[body] ?? entity;
    },
  );

/**
 * Strips quoted lines (the parent comment repeated), HTML, links and extra whitespace. Returns null when fewer than
 * three letters remain, so the caller drops the comment.
 */
export const cleanCommentText = (
  raw: string | null | undefined,
): string | null => {
  if (!raw || raw.trim().length === 0) {
    return null;
  }
  const lines = raw
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('>'));
  let text = lines.join(' ');
  text = htmlDecode(text.replace(/<[^>]+>/g, ' '));
  text = text.replace(/(https?:\/\/|www\.)\S+/gi, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  if ((text.match(/\p{L}/gu) ?? []).length < 3) {
    return null;
  }
  if (text.length > MAX_CLEAN_LENGTH) {
    const cut = text.lastIndexOf(' ', MAX_CLEAN_LENGTH);
    text =
      text.slice(0, cut > MAX_CLEAN_LENGTH / 2 ? cut : MAX_CLEAN_LENGTH) + '…';
  }
  return text;
};
