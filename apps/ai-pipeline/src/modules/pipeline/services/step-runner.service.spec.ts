import type { ClaudeOptions } from '../../claude/config/claude-options';
import type { PipelineStep } from '../types/pipeline-step';
import { StepRunner } from './step-runner.service';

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

const step: PipelineStep<string[]> = {
  name: 'geolocation',
  isPending: async () => true,
  parse: (text) => {
    try {
      return JSON.parse(text) as string[];
    } catch {
      return null;
    }
  },
  empty: () => [],
  store: async () => undefined,
};

describe('StepRunner', () => {
  const create = vi.fn();
  const runner = new StepRunner(
    { beta: { messages: { create } } } as never,
    {
      step: () => ({
        model: 'claude-haiku-5-5',
        maxTokens: 4000,
        effort: 'low',
        prompt: 'instructions',
      }),
    } as unknown as ClaudeOptions,
  );

  // A block: a returned mock would be called by Vitest as the cleanup.
  beforeEach(() => {
    create.mockReset();
  });

  it('sends the same cached prefix for every comment, with the comment after it', () => {
    const { messages: firstMessages, ...first } = runner.request(step, 'első');
    const { messages: secondMessages, ...second } = runner.request(
      step,
      'második',
    );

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
    await runner.warmCache(step);

    expect(create.mock.calls[0][0]).toEqual({
      ...runner.request(step, '.'),
      max_tokens: 0,
    });
  });

  it('throws on an unreadable answer, so the comment is retried', async () => {
    create.mockResolvedValue(answer('["Wi', 'max_tokens'));
    await expect(runner.run(step, 'szöveg')).rejects.toThrow('max_tokens');
  });

  it('reads the answer with the step', async () => {
    create.mockResolvedValue(answer('["Wien"]'));
    expect(await runner.run(step, 'szöveg')).toEqual(['Wien']);
  });

  it('takes a refusal as the empty result of the step', async () => {
    create.mockResolvedValue(answer('', 'refusal'));
    expect(await runner.run(step, 'szöveg')).toEqual([]);
  });
});
