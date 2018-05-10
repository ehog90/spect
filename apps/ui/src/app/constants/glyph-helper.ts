const glyphs = {
  'channel-lopotok': true,
  kuruc: true,
  alfahir: true,
  '444hu': true,
  '888hu': true,
  hvg: true,
};

export function forumHasGlyph(forum: string): boolean {
  return glyphs[forum] || false;
}
