import { USER_BLOCK_TYPES, UserBlockType } from '@ehog90/spect-entities';

import type { DisqusBlock } from '@spect-user-worker/types/user.type';

const BLOCK_TYPE_LABELS: Record<UserBlockType, string> = {
  SMALL: '🟢 SMALL (1 day)',
  MEDIUM: '🟡 MEDIUM (1 week)',
  LARGE: '🟠 LARGE (1 month)',
  MEGA: '🔴 MEGA (indefinite)',
};

export function describeBlockType(type: UserBlockType): string {
  return BLOCK_TYPE_LABELS[type] ?? `❔ ${type}`;
}

export function describeDisqusBlock(block: DisqusBlock): string {
  const until = block.until
    ? `until ${new Date(block.until).toISOString()}`
    : 'forever ♾️';
  return `${describeBlockType(block.type)} ${until}`;
}

// Case-insensitive; returns undefined for unknown values.
export function parseBlockType(value: unknown): UserBlockType | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const upper = value.trim().toUpperCase();
  return USER_BLOCK_TYPES.find((type) => type === upper);
}
