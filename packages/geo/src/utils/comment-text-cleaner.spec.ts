import {
  cleanCommentText,
  htmlDecode,
  MAX_CLEAN_LENGTH,
} from './comment-text-cleaner';

describe('cleanCommentText', () => {
  it('drops quoted lines, HTML, links and extra whitespace', () => {
    expect(
      cleanCommentText(
        '> idézet\nVálasz <b>Budapestről</b>  https://example.hu/x &amp; www.x.hu\n\n',
      ),
    ).toBe('Válasz Budapestről &');
  });

  it('returns null when fewer than three letters are left', () => {
    expect(cleanCommentText('https://example.hu/kep.jpg')).toBeNull();
    expect(cleanCommentText('ok 1234')).toBeNull();
    expect(cleanCommentText(null)).toBeNull();
    expect(cleanCommentText('   ')).toBeNull();
  });

  it('cuts long texts at a word', () => {
    const text = cleanCommentText(`${'szó '.repeat(500)}vége`)!;
    expect(text.endsWith('…')).toBe(true);
    expect(text.length).toBeLessThanOrEqual(MAX_CLEAN_LENGTH + 1);
    expect(text.at(-2)).not.toBe(' ');
  });

  it('decodes named and numeric entities', () => {
    expect(htmlDecode('&quot;a&quot; &#233; &#xE1; &nbsp;&unknown;')).toBe(
      '"a" é á  &unknown;',
    );
  });
});
