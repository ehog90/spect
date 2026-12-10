import type {
  CommentTextQuery,
  CommentTextQueryTree,
} from '@ehog90/spect-common';
import { mongo } from 'mongoose';

const RAW = 'comment.message.raw';

const escapeRegex = (text: string): string =>
  text.replace(/[\\^$.|?*+()[\]{}\-#\s]/g, (c) => `\\${c}`);

// Containment, not equality: no ^ or $ anchors, so it matches anywhere in the message. The text is matched
// literally: every regular expression character is escaped.
const toRegex = (text: string) => new mongo.BSONRegExp(escapeRegex(text), 'is');

const toFilter = (node: CommentTextQueryTree): Record<string, unknown> => {
  switch (node.kind) {
    case 'term':
      return node.negated
        ? { [RAW]: { $not: toRegex(node.text) } }
        : { [RAW]: toRegex(node.text) };
    case 'and':
      return { $and: node.operands.map(toFilter) };
    case 'or':
      return { $or: node.operands.map(toFilter) };
  }
};

/** The MongoDB filter on `comment.message.raw` for a comment text query. */
export const commentTextFilter = (
  query: CommentTextQuery,
): Record<string, unknown> => toFilter(query.tree);
