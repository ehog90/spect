import { orderNames } from './user-details.dto';

describe('orderNames', () => {
  it('puts the custom name first, then the other names, then the Disqus names', () => {
    expect(
      orderNames(
        'Custom',
        ['Other'],
        [{ displayName: 'Disqus', userName: 'disqus' }],
      ),
    ).toEqual([
      { displayName: 'Custom', userName: null },
      { displayName: 'Other', userName: null },
      { displayName: 'Disqus', userName: 'disqus' },
    ]);
  });

  it('does not repeat a display name of the custom or other names', () => {
    expect(
      orderNames(
        'Same',
        ['Same', 'Other'],
        [{ displayName: 'Other', userName: 'other' }],
      ),
    ).toEqual([
      { displayName: 'Same', userName: null },
      { displayName: 'Other', userName: null },
    ]);
  });

  it('keeps repeated Disqus names (the check only looks at names without a user name)', () => {
    const known = [
      { displayName: 'A', userName: 'a1' },
      { displayName: 'A', userName: 'a2' },
    ];
    expect(orderNames(null, [], known)).toEqual(known);
  });

  it('skips a blank custom name', () => {
    expect(orderNames('  ', [], [])).toEqual([]);
  });
});
