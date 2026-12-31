import { EnabledForums, RELOAD_RETRY_MS } from './enabled-forums.service';

describe('EnabledForums', () => {
  const getAllWatchedForums = vi.fn();
  let forums: EnabledForums;
  const geolocation = (...ids: string[]) =>
    ids.map((id) => forums.stepsOf(id).has('geolocation'));

  beforeEach(() => {
    getAllWatchedForums.mockReset();
    forums = new EnabledForums({ getAllWatchedForums } as never);
  });

  afterEach(() => {
    forums.onModuleDestroy();
    vi.useRealTimers();
  });

  it('loads the switched on forums at the start and replaces them on a reload', async () => {
    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'on', aiPipeline: { geolocation: true } },
      { disqusId: 'off', aiPipeline: { geolocation: false } },
      { disqusId: 'old' },
      // The flag of the earlier localizer is not read any more.
      { disqusId: 'legacy', geolocatable: true },
    ]);
    await forums.onModuleInit();
    expect(geolocation('on', 'off', 'old', 'legacy')).toEqual([
      true,
      false,
      false,
      false,
    ]);

    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'off', aiPipeline: { geolocation: true } },
    ]);
    await forums.reload('test');
    expect(geolocation('on', 'off')).toEqual([false, true]);
  });

  it('loads only once at the start, without a timer', async () => {
    vi.useFakeTimers();
    getAllWatchedForums.mockResolvedValue([]);
    await forums.onModuleInit();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(getAllWatchedForums).toHaveBeenCalledTimes(1);
  });

  it('merges the signals that arrive during a reload into one more reload', async () => {
    let finish!: () => void;
    getAllWatchedForums
      .mockReturnValueOnce(
        new Promise((resolve) => (finish = () => resolve([]))),
      )
      .mockResolvedValue([
        { disqusId: 'new', aiPipeline: { geolocation: true } },
      ]);
    const first = forums.reload('one');
    const second = forums.reload('two');
    const third = forums.reload('three');
    finish();
    await Promise.all([first, second, third]);
    expect(getAllWatchedForums).toHaveBeenCalledTimes(2);
    expect(geolocation('new')).toEqual([true]);
  });

  it('keeps the previous list when a reload fails, and tries again later', async () => {
    vi.useFakeTimers();
    getAllWatchedForums.mockResolvedValueOnce([
      { disqusId: 'on', aiPipeline: { geolocation: true } },
    ]);
    await forums.onModuleInit();
    getAllWatchedForums.mockRejectedValueOnce(new Error('down'));
    await forums.reload('test');
    expect(geolocation('on')).toEqual([true]);

    getAllWatchedForums.mockResolvedValueOnce([]);
    await vi.advanceTimersByTimeAsync(RELOAD_RETRY_MS);
    expect(getAllWatchedForums).toHaveBeenCalledTimes(3);
    expect(geolocation('on')).toEqual([false]);
  });

  it('stops the start when the forums cannot be loaded', async () => {
    getAllWatchedForums.mockRejectedValueOnce(new Error('down'));
    await expect(forums.onModuleInit()).rejects.toThrow('down');
  });
});
