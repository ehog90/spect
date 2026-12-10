import type { CommentTextQueryNode } from '@ehog90/spect-common';
import * as z from 'zod';

const CONTAINS_DESCRIPTION =
  'Plain text the comment must contain: it matches when the text appears anywhere in the comment, case-insensitively, also inside a longer word (so a word stem matches its inflected forms). It is not an exact match and not a regular expression.';
const NOT_DESCRIPTION =
  'A node the comment must not match, for example { "contains": "nyugdíj" } for comments that do not contain that text.';
const NODE_DESCRIPTION =
  'A boolean comment text query node. Set exactly one of contains, not, and, or. A single { "contains": "..." } is a complete query.';

/** The JSON schema of a query node, for the tool parameters and results. */
export const CommentTextQueryNodeSchema: z.ZodType<CommentTextQueryNode> = z
  .object({
    contains: z.string().nullable().optional().describe(CONTAINS_DESCRIPTION),
    get not() {
      return CommentTextQueryNodeSchema.nullable()
        .optional()
        .describe(NOT_DESCRIPTION);
    },
    get and() {
      return z
        .array(CommentTextQueryNodeSchema)
        .nullable()
        .optional()
        .describe('Nodes the comment must all match.');
    },
    get or() {
      return z
        .array(CommentTextQueryNodeSchema)
        .nullable()
        .optional()
        .describe('Nodes of which the comment must match at least one.');
    },
  })
  .describe(NODE_DESCRIPTION);
