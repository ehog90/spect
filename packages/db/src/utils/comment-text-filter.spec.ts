import {
  CommentTextQuery,
  type CommentTextQueryNode,
} from '@ehog90/spect-common';
import { mongo } from 'mongoose';

import { commentTextFilter } from './comment-text-filter';

const create = (node: CommentTextQueryNode): CommentTextQuery =>
  CommentTextQuery.tryCreate(node).query!;

describe('commentTextFilter', () => {
  it('matches anywhere, not only the whole text', () => {
    const filter = commentTextFilter(create({ contains: 'Autis' }));
    const regex = filter['comment.message.raw'] as InstanceType<
      typeof mongo.BSONRegExp
    >;
    // No ^/$ anchors: the text may appear anywhere, also inside a longer word ("autista").
    expect(regex.pattern).toBe('autis');
    expect(regex.options).toContain('i');
    expect(new RegExp(regex.pattern, 'i').test('Szerintem ő AUTISTA.')).toBe(
      true,
    );
  });

  it('matches terms literally', () => {
    const filter = commentTextFilter(
      create({ and: [{ contains: 'a.b' }, { not: { contains: 'c+' } }] }),
    ) as {
      $and: Record<
        string,
        { $not?: InstanceType<typeof mongo.BSONRegExp> } & InstanceType<
          typeof mongo.BSONRegExp
        >
      >[];
    };
    expect(filter.$and[0]['comment.message.raw'].pattern).toBe('a\\.b');
    expect(filter.$and[1]['comment.message.raw'].$not?.pattern).toBe('c\\+');
  });
});
