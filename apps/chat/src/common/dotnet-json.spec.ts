import {
  dateTimeOffsetValue,
  dotnetJson,
  escapeDataString,
  jsonDateTimeOffset,
  roundTripDateTimeOffset,
} from './dotnet-json';

describe('dotnetJson', () => {
  it('escapes like the System.Text.Json default encoder', () => {
    expect(dotnetJson({ text: 'Kovács „Anna” <b>&\'+` "x"\\\n\u0001' })).toBe(
      '{"text":"Kov\\u00E1cs \\u201EAnna\\u201D \\u003Cb\\u003E\\u0026\\u0027\\u002B\\u0060 \\u0022x\\u0022\\\\\\n\\u0001"}',
    );
  });

  it('keeps nulls, skips undefined and honours toJSON', () => {
    expect(
      dotnetJson({
        a: null,
        b: undefined,
        c: [undefined, 1.5],
        d: { toJSON: () => 'x' },
      }),
    ).toBe('{"a":null,"c":[null,1.5],"d":"x"}');
  });

  it('writes DateTimeOffset values unescaped', () => {
    const date = new Date('2026-12-09T16:44:30.872Z');
    expect(dotnetJson({ at: dateTimeOffsetValue(date) })).toBe(
      '{"at":"2026-12-09T16:44:30.872+00:00"}',
    );
    expect(jsonDateTimeOffset(new Date('2026-12-09T16:44:30.800Z'))).toBe(
      '2026-12-09T16:44:30.8+00:00',
    );
    expect(jsonDateTimeOffset(date, 60)).toBe('2026-12-09T17:44:30.872+01:00');
    expect(roundTripDateTimeOffset(date)).toBe(
      '2026-12-09T16:44:30.8720000+00:00',
    );
  });

  it('escapes URI data like Uri.EscapeDataString', () => {
    expect(escapeDataString("a b!'()*é")).toBe('a%20b%21%27%28%29%2A%C3%A9');
  });
});
