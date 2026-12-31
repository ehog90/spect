import type { CommentMessage } from '../types/comment-message';
import { fromCustomId, toCustomId } from '../types/topics';
import { PipelineService } from './pipeline.service';

const message = (
  disqusId: string,
  raw: string,
  forumId = 'forum',
): CommentMessage => ({ forumId, commentBody: { disqusId, message: { raw } } });

describe('PipelineService', () => {
  const geolocation = { name: 'geolocation', isPending: vi.fn() };
  const other = { name: 'other', isPending: vi.fn() };
  const enabled: Record<string, string[]> = {
    forum: ['geolocation', 'other'],
    geo: ['geolocation'],
  };
  const service = new PipelineService(
    [geolocation, other] as never,
    { stepsOf: (forumId: string) => new Set(enabled[forumId] ?? []) } as never,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    geolocation.isPending.mockResolvedValue(true);
    other.isPending.mockResolvedValue(true);
  });

  it('gives the cleaned text and the switched on, pending steps of a comment', async () => {
    expect(await service.toRun(message('1', '<p>Bécsben vagyok</p>'))).toEqual({
      commentId: '1',
      text: 'Bécsben vagyok',
      steps: [geolocation, other],
    });
    expect(await service.toRun(message('1', 'Bécsben', 'geo'))).toEqual({
      commentId: '1',
      text: 'Bécsben',
      steps: [geolocation],
    });
  });

  it('leaves out the steps that have run already', async () => {
    geolocation.isPending.mockResolvedValue(false);
    expect((await service.toRun(message('1', 'Bécsben')))?.steps).toEqual([
      other,
    ]);
    other.isPending.mockResolvedValue(false);
    expect(await service.toRun(message('1', 'Bécsben'))).toBeNull();
  });

  it.each([
    [
      'of a forum with no step switched on',
      message('1', 'Bécsben vagyok', 'off'),
    ],
    ['without a text', message('1', 'https://example.hu/kep.jpg')],
    ['without an ID', { forumId: 'forum' }],
    ['that is not JSON', null],
  ])('skips a comment %s without a query', async (_, comment) => {
    expect(await service.toRun(comment)).toBeNull();
    expect(geolocation.isPending).not.toHaveBeenCalled();
  });

  it('finds a step by its name', () => {
    expect(service.step('other')).toBe(other);
    expect(service.step('removed')).toBeUndefined();
  });
});

describe('custom_id', () => {
  it('carries the step and the comment through a batch', () => {
    expect(toCustomId('geolocation', '123')).toBe('geolocation-123');
    expect(fromCustomId('geolocation-123')).toEqual({
      step: 'geolocation',
      commentId: '123',
    });
  });

  it.each(['123', '-123', 'geolocation-'])('rejects %s', (customId) => {
    expect(fromCustomId(customId)).toBeNull();
  });
});
