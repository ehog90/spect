import type { DisqusBlock, DisqusBlockType } from '@app/types/user.type';

export const DISQUS_BLOCK_LABELS: Record<DisqusBlockType, string> = {
   SMALL: 'Kisblokk',
   MEDIUM: 'Középblokk',
   LARGE: 'Nagyblokk',
   MEGA: 'Megablokk',
};

/** The block types from the lightest to the heaviest, with their labels. */
export const DISQUS_BLOCK_OPTIONS = (Object.keys(DISQUS_BLOCK_LABELS) as DisqusBlockType[]).map((type) => ({
   type,
   label: DISQUS_BLOCK_LABELS[type],
}));

export function disqusBlockLabel(type: DisqusBlockType): string {
   return DISQUS_BLOCK_LABELS[type] ?? type;
}

/** 1 (small) to 4 (mega). */
export const DISQUS_BLOCK_SEVERITY: Record<DisqusBlockType, number> = {
   SMALL: 1,
   MEDIUM: 2,
   LARGE: 3,
   MEGA: 4,
};

export type ActiveDisqusBlock = {
   type: DisqusBlockType;
   label: string;
   severity: number;
   /** `null` for the indefinite (MEGA) block. */
   until: Date | null;
};

/** The block if it is still in force: one whose `until` has elapsed is no block any more. */
export function activeDisqusBlock(
   block: DisqusBlock | null | undefined,
   now = Date.now(),
): ActiveDisqusBlock | null {
   if (!block) return null;

   const parsed = block.until ? new Date(block.until) : null;
   const until = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
   if (until && until.getTime() <= now) return null;

   return {
      type: block.type,
      label: disqusBlockLabel(block.type),
      severity: DISQUS_BLOCK_SEVERITY[block.type] ?? 1,
      until,
   };
}
