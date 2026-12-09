import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { UserWorkerClient } from '../services/user-worker-client.service';

const TYPES = ['SMALL', 'MEDIUM', 'LARGE', 'MEGA'];

const DisqusBlockResult = z.object({
  userId: z.string(),
  // Any JSON: the block as the user worker returned it.
  disqusBlocked: z.any(),
});

/** The user ID, and the user's Disqus block after the call (type and period); null when the user is not blocked. */
type DisqusBlockResult = { userId: string; disqusBlocked: unknown };

const BLOCK_ANNOTATIONS = {
  readOnlyHint: false,
  idempotentHint: true,
  destructiveHint: false,
  openWorldHint: false,
};

@Injectable()
export class DisqusBlockTools {
  constructor(private readonly userWorker: UserWorkerClient) {}

  @Tool({
    name: 'set_disqus_block',
    title: 'Block a user on Disqus',
    description:
      'Block a user on Disqus for a period: SMALL = 1 day, MEDIUM = 1 week, LARGE = 1 month, MEGA = indefinite. ' +
      "Blocking an already blocked user replaces the block and restarts the period. The owner's profile cannot be blocked. " +
      'Call it only when the user explicitly asks to block that user and says the block type. ' +
      'When the user asks for a block without saying the type, do not call it: call show_results with the disqusBlockChoice field (userId), because the client only shows the type choice from that block.',
    inputSchema: z.object({
      userId: z.string().describe('Disqus user ID of the user to block.'),
      type: z
        .string()
        .describe(
          'SMALL (1 day), MEDIUM (1 week), LARGE (1 month) or MEGA (indefinite).',
        ),
    }),
    outputSchema: DisqusBlockResult,
    annotations: { title: 'Block a user on Disqus', ...BLOCK_ANNOTATIONS },
  })
  async setDisqusBlock({
    userId,
    type,
  }: {
    userId: string;
    type: string;
  }): Promise<DisqusBlockResult> {
    const id = validateUserId(userId);
    const normalizedType = type?.trim().toUpperCase() ?? '';
    if (!TYPES.includes(normalizedType)) {
      throw new ArgumentError(`type must be one of ${TYPES.join(', ')}.`);
    }
    return toResult(
      id,
      await this.userWorker.setDisqusBlock(id, normalizedType),
    );
  }

  @Tool({
    name: 'lift_disqus_block',
    title: 'Lift a Disqus block',
    description:
      'Lift the Disqus block of a user. Call it only when the user explicitly asks for it.',
    inputSchema: z.object({
      userId: z.string().describe('Disqus user ID of the user to unblock.'),
    }),
    outputSchema: DisqusBlockResult,
    annotations: { title: 'Lift a Disqus block', ...BLOCK_ANNOTATIONS },
  })
  async liftDisqusBlock({
    userId,
  }: {
    userId: string;
  }): Promise<DisqusBlockResult> {
    const id = validateUserId(userId);
    return toResult(id, await this.userWorker.liftDisqusBlock(id));
  }
}

const validateUserId = (userId: string): string => {
  const id = userId?.trim() ?? '';
  if (id.length === 0) {
    throw new ArgumentError(
      'userId is required: use the Disqus user ID (search_users finds it from a name).',
    );
  }
  return id;
};

/** The block of the returned user, by its exact property name. */
const toResult = (userId: string, user: unknown): DisqusBlockResult => {
  const block =
    typeof user === 'object' && user !== null && !Array.isArray(user)
      ? (user as Record<string, unknown>).disqusBlocked
      : undefined;
  return {
    userId,
    disqusBlocked: block === undefined || block === null ? null : block,
  };
};
