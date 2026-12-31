import { EnabledForums } from './enabled-forums.service';

describe('EnabledForums', () => {
  const getAllWatchedForums = vi.fn();
  let forums: EnabledForums;

  beforeEach(() => {
    getAllWatchedForums.mockReset();
    forums = new EnabledForums({ getAllWatchedForums } as never);
  });

  it('loads the switched on forums at the start and replaces them on a refresh', async () => {
    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'on', aiPipeline: { geolocation: true } },
      { disqusId: 'off', aiPipeline: { geolocation: false } },
      { disqusId: 'old' },
      // The flag of the earlier localizer is not read any more.
      { disqusId: 'legacy', geolocatable: true },
    ]);
    await forums.onModuleInit();
    expect(
      ['on', 'off', 'old', 'legacy'].map((id) =>
        forums.stepsOf(id).has('geolocation'),
      ),
    ).toEqual([true, false, false, false]);

    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'off', aiPipeline: { geolocation: true } },
    ]);
    await forums.refresh();
    expect(
      ['on', 'off'].map((id) => forums.stepsOf(id).has('geolocation')),
    ).toEqual([false, true]);
  });

  it('keeps the previous list when a refresh fails', async () => {
    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'on', aiPipeline: { geolocation: true } },
    ]);
    await forums.onModuleInit();
    getAllWatchedForums.mockRejectedValueOnce(new Error('down'));
    await forums.refresh();
    expect(forums.stepsOf('on').has('geolocation')).toBe(true);
  });

  it('stops the start when the forums cannot be loaded', async () => {
    getAllWatchedForums.mockRejectedValueOnce(new Error('down'));
    await expect(forums.onModuleInit()).rejects.toThrow('down');
  });
});
