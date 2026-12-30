import type { LocalizerOptions } from '../../claude/config/localizer-options';
import { PlaceExtractor } from './place-extractor.service';

const answer = (text: string, stopReason = 'end_turn') => ({
  content: [{ type: 'text', text }],
  stop_reason: stopReason,
  usage: {
    input_tokens: 30,
    output_tokens: 10,
    cache_read_input_tokens: 2000,
    cache_creation_input_tokens: 0,
  },
});

describe('PlaceExtractor', () => {
  const create = vi.fn();
  const extractor = new PlaceExtractor(
    { beta: { messages: { create } } } as never,
    {
      model: 'claude-haiku-5-5',
      maxTokens: 4000,
      effort: 'low',
      systemPrompt: 'instructions',
    } as LocalizerOptions,
  );

  // A block: a returned mock would be called by Vitest as the cleanup.
  beforeEach(() => {
    create.mockReset();
  });

  it('sends the same cached prefix for every comment, with the comment after it', () => {
    const { messages: firstMessages, ...first } = extractor.request('első');
    const { messages: secondMessages, ...second } =
      extractor.request('második');

    expect(first.system).toEqual([
      {
        type: 'text',
        text: 'instructions',
        cache_control: { type: 'ephemeral', ttl: '1h' },
      },
    ]);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(firstMessages).toEqual([{ role: 'user', content: 'első' }]);
    expect(secondMessages).toEqual([{ role: 'user', content: 'második' }]);
  });

  it('warms the cache with the same prefix, and only logs a failure', async () => {
    create.mockRejectedValue(new Error('overloaded'));
    await extractor.warmCache();

    expect(create.mock.calls[0][0]).toEqual({
      ...extractor.request('.'),
      max_tokens: 0,
    });
  });

  it('throws on an unreadable answer, so the comment is retried', async () => {
    create.mockResolvedValue(answer('{"places":[{"la', 'max_tokens'));
    await expect(extractor.extract('szöveg')).rejects.toThrow('max_tokens');
  });

  it('takes a refusal as no places', async () => {
    create.mockResolvedValue(answer('', 'refusal'));
    expect(await extractor.extract('szöveg')).toEqual([]);
  });
});
