import Anthropic from '@anthropic-ai/sdk';

import { sseFrame } from '../controllers/chat.controller';
import { cleanSummary } from '../../conversations/services/conversation-summarizer.service';
import { McpError } from '../../mcp/services/spect-mcp-tools.service';
import { errorMessage, InvalidEditError } from './errors';
import {
  activityCommand,
  formatName,
  intArgument,
  toolResult,
  toParams,
  withCacheBreakpoint,
} from './messages';
import { describeSearch, readSearchCriteria } from '../tools/show-results';
import { attachVoteBlock, readVoteQuery } from '../tools/vote-tools';
import { EntitySelection } from '../../responses/utils/entity-selection';
import { dotnetJson } from '../../../common/utils/dotnet-json';
import {
  deserializeMessages,
  serializeMessages,
} from '../../conversations/services/conversation-repository.service';

describe('messages', () => {
  it('round-trips a history written by the .NET chat byte for byte', () => {
    const stored =
      '[{"role":"user","content":[{"type":"text","text":"Ki az a Kov\\u00E1cs Anna?"}]},' +
      '{"role":"assistant","content":[{"type":"thinking","thinking":"","signature":"CAQS\\u002BWDd/x="},' +
      '{"type":"tool_use","id":"toolu_1","name":"search_users","input":{"keyword":"Kov\\u00E1cs Anna"}}]},' +
      '{"role":"user","content":[{"type":"tool_result","tool_use_id":"toolu_1","content":[{"type":"text","text":"[{\\u0022userId\\u0022:\\u00221001\\u0022}]"}],"is_error":false}]},' +
      '{"role":"user","content":[{"type":"tool_result","tool_use_id":"toolu_2","content":"Attached. Now write the answer."}]}]';
    expect(serializeMessages(deserializeMessages(stored))).toBe(stored);
  });

  it('rebuilds response blocks as params and marks only the sent copy', () => {
    const blocks = [
      { type: 'thinking', thinking: '', signature: 'sig' },
      { type: 'text', text: 'x', citations: null },
      {
        type: 'tool_use',
        id: 't',
        name: 'n',
        input: { a: 1 },
        caller: { type: 'direct' },
      },
    ] as unknown as Anthropic.Beta.BetaContentBlock[];
    expect(toParams(blocks)).toEqual([
      { type: 'thinking', thinking: '', signature: 'sig' },
      { type: 'text', text: 'x' },
      { type: 'tool_use', id: 't', name: 'n', input: { a: 1 } },
    ]);
    const pending = [toolResult('t', 'ok')];
    const sent = withCacheBreakpoint(pending);
    expect(sent.content).toEqual([
      {
        type: 'tool_result',
        tool_use_id: 't',
        content: 'ok',
        cache_control: { type: 'ephemeral' },
      },
    ]);
    expect(pending[0]).not.toHaveProperty('cache_control');
  });

  it('reads slash commands like the .NET chat', () => {
    expect(activityCommand(' /last_active_threads ', null)).toEqual({
      prompt: 'last_active_threads',
      arguments: null,
    });
    expect(activityCommand('/last_active_threads 48', null)).toBeNull();
    expect(() =>
      intArgument({ prompt: 'x', arguments: { count: 'sok' } }, 'count', 10),
    ).toThrow("count must be a whole number, got 'sok'.");
    expect(
      intArgument({ prompt: 'x', arguments: { count: ' +5 ' } }, 'count', 10),
    ).toBe(5);
    expect(formatName('Anni', 'Kovács Anna', '1')).toBe('Anni (Kovács Anna)');
    expect(formatName(' ', null, '1')).toBe('1');
  });
});

describe('errors', () => {
  it('maps errors to the client messages', () => {
    expect(errorMessage(new InvalidEditError('nope'))).toBe('nope');
    expect(
      errorMessage(new McpError('Request failed (remote): Unknown prompt')),
    ).toBe(
      'The command could not be run: Request failed (remote): Unknown prompt',
    );
    expect(
      errorMessage(
        new Anthropic.RateLimitError(429, undefined, 'x', new Headers()),
      ),
    ).toBe('Claude is rate limited right now. Try again in a minute.');
    expect(errorMessage(new Error('?'))).toBeNull();
  });

  it('formats server-sent events', () => {
    expect(sseFrame('error', { message: "can't" })).toBe(
      'event: error\ndata: {"message":"can\\u0027t"}\n\n',
    );
  });
});

describe('tools answered by the chat', () => {
  it('builds a normalised comment search', () => {
    const result = readSearchCriteria({
      query: { contains: '  Adó ' },
      userIds: [' 1', 1, '2'],
      limit: 500,
    });
    expect(result).toEqual({
      search: {
        query: { contains: 'adó' },
        userIds: ['1', '2'],
        forumIds: [],
        limit: 100,
      },
    });
    expect(readSearchCriteria({ query: 'x' })).toEqual({
      error:
        'query must be an object with exactly one of contains, not, and, or.',
    });
    expect(
      describeSearch({ query: null, userIds: [], forumIds: [], limit: 20 }),
    ).toBe('all forums, no text condition; newest 20 first');
  });

  it('attaches vote blocks with fixed windows', () => {
    const query = readVoteQuery({
      userId: 5,
      vote: 'UP',
      from: '2026-12-01T10:00:00+01:00',
      to: '2026-12-02T10:00:00Z',
    });
    expect('query' in query).toBe(true);
    if (!('query' in query)) return;
    const selection = new EntitySelection();
    expect(attachVoteBlock('get_user_votes', query.query, selection)).toContain(
      'the upvotes of user 5 on comments posted from 2026-12-01T10:00:00.0000000+01:00 to 2026-12-02T10:00:00.0000000+00:00',
    );
    expect(dotnetJson(selection.userVotes)).toBe(
      '[{"userId":"5","vote":"up","from":"2026-12-01T10:00:00+01:00","to":"2026-12-02T10:00:00+00:00","lastHours":null,"limit":50}]',
    );
    expect(readVoteQuery({ userId: '5', vote: 'x' })).toEqual({
      error: 'vote must be all, up or down.',
    });
  });

  it('cleans summaries', () => {
    expect(cleanSummary('„Kovács Anna adatlapja.”\nmásodik')).toBe(
      'Kovács Anna adatlapja',
    );
    expect(cleanSummary('  ')).toBeNull();
    expect(cleanSummary('a'.repeat(130))?.length).toBe(120);
  });
});
