import type { CommentMessage } from '../types/comment-message';
import { CommentPlacesService } from './comment-places.service';

const message = (
  disqusId: string,
  raw: string,
  forumId = 'forum',
): CommentMessage => ({ forumId, commentBody: { disqusId, message: { raw } } });

const place = (label: string, query: string, countryCode: string | null) => ({
  label,
  query,
  countryCode,
  zoom: 10,
  approximate: false,
});

describe('CommentPlacesService', () => {
  const forums = { has: (forumId: string) => forumId === 'forum' };
  const comments = { isWithoutGeo: vi.fn(), setCommentGeo: vi.fn() };
  const geocoder = { search: vi.fn() };
  const service = new CommentPlacesService(
    forums as never,
    comments as never,
    geocoder as never,
    { model: 'claude-haiku-5-5' } as never,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    comments.isWithoutGeo.mockResolvedValue(true);
  });

  it('gives the cleaned text of a new comment of a geolocatable forum', async () => {
    expect(
      await service.toAnalyse(message('1', '<p>Bécsben vagyok</p>')),
    ).toEqual({ commentId: '1', text: 'Bécsben vagyok' });
  });

  it.each([
    ['of another forum', message('1', 'Bécsben vagyok', 'other')],
    ['without a text', message('1', 'https://example.hu/kep.jpg')],
    ['without an ID', { forumId: 'forum' }],
    ['that is not JSON', null],
  ])('skips a comment %s without a query', async (_, comment) => {
    expect(await service.toAnalyse(comment)).toBeNull();
    expect(comments.isWithoutGeo).not.toHaveBeenCalled();
  });

  it('skips a comment that already has its places', async () => {
    comments.isWithoutGeo.mockResolvedValue(false);
    expect(await service.toAnalyse(message('1', 'Bécsben vagyok'))).toBeNull();
  });

  it('stores the extracted places on the comment with the answers of the geocoder', async () => {
    geocoder.search.mockImplementation(async (query: string) =>
      query === 'Wien'
        ? [
            {
              displayName: 'Wien, Österreich',
              lat: 48.2,
              lon: 16.37,
              type: 'city',
            },
          ]
        : [],
    );
    await service.store('1', [
      place('Bécs', 'Wien', 'at'),
      place('Sehonnafölde', 'Sehonnafölde', null),
    ]);

    expect(geocoder.search).toHaveBeenCalledWith('Wien', 'at', 'hu', 1);
    expect(comments.setCommentGeo).toHaveBeenCalledWith('1', {
      at: expect.any(Date),
      model: 'claude-haiku-5-5',
      places: [
        {
          ...place('Bécs', 'Wien', 'at'),
          geocoded: {
            lat: 48.2,
            lon: 16.37,
            address: 'Wien, Österreich',
            type: 'city',
          },
        },
        {
          ...place('Sehonnafölde', 'Sehonnafölde', null),
          geocoded: null,
        },
      ],
    });
  });

  it('stores nothing when the geocoder fails, so the comment is retried', async () => {
    geocoder.search.mockRejectedValue(new Error('unavailable'));
    await expect(
      service.store('1', [place('Bécs', 'Wien', 'at')]),
    ).rejects.toThrow('unavailable');
    expect(comments.setCommentGeo).not.toHaveBeenCalled();
  });
});
