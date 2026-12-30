import { GeolocatableForums } from './geolocatable-forums.service';

describe('GeolocatableForums', () => {
  const getAllWatchedForums = vi.fn();
  let forums: GeolocatableForums;

  beforeEach(() => {
    getAllWatchedForums.mockReset();
    forums = new GeolocatableForums({ getAllWatchedForums } as never);
  });

  it('loads the switched on forums at the start and replaces them on a refresh', async () => {
    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'on', geolocatable: true },
      { disqusId: 'off', geolocatable: false },
      { disqusId: 'old' },
    ]);
    await forums.onModuleInit();
    expect(['on', 'off', 'old'].map((id) => forums.has(id))).toEqual([
      true,
      false,
      false,
    ]);

    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'off', geolocatable: true },
    ]);
    await forums.refresh();
    expect(['on', 'off'].map((id) => forums.has(id))).toEqual([false, true]);
  });

  it('keeps the previous list when a refresh fails', async () => {
    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'on', geolocatable: true },
    ]);
    await forums.onModuleInit();
    getAllWatchedForums.mockRejectedValueOnce(new Error('down'));
    await forums.refresh();
    expect(forums.has('on')).toBe(true);
  });

  it('stops the start when the forums cannot be loaded', async () => {
    getAllWatchedForums.mockRejectedValueOnce(new Error('down'));
    await expect(forums.onModuleInit()).rejects.toThrow('down');
  });
});
