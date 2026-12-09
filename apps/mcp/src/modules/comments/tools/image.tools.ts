import type { CallToolResult } from '@modelcontextprotocol/server';
import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { readOnly } from '../../../common/utils/mcp-schema';
import { CommentRepositoryService } from '../services/comment-repository.service';
import { MediaThumbnailStore } from '../services/media-thumbnail-store.service';

const MAX_IMAGES = 10;

@Injectable()
export class ImageTools {
  constructor(
    private readonly commentRepository: CommentRepositoryService,
    private readonly thumbnails: MediaThumbnailStore,
  ) {}

  @Tool({
    name: 'get_comment_images',
    title: 'Get comment images',
    description:
      'Get the pictures attached to a comment as small thumbnails (at most about 200 px, never the full-size image), returned as image content. Each image is preceded by a text line with its name. Returns a text note when the comment has no saved images. Comments with images have a non-zero ImageCount. Fails when the comment does not exist.',
    inputSchema: z.object({
      commentId: z
        .string()
        .describe(
          'Disqus comment ID (the DisqusId of a comment returned by another tool).',
        ),
    }),
    annotations: readOnly('Get comment images'),
  })
  async getCommentImages({
    commentId,
  }: {
    commentId: string;
  }): Promise<CallToolResult> {
    const comment = await this.commentRepository.getComment(commentId);
    if (!comment) {
      throw new ArgumentError(`No comment with ID ${commentId}.`);
    }
    const images = comment.images ?? [];
    const content: CallToolResult['content'] = [];
    if (images.length === 0) {
      content.push({ type: 'text', text: 'The comment has no saved images.' });
      return { content };
    }

    for (const [i, image] of images.slice(0, MAX_IMAGES).entries()) {
      const index = i + 1;
      const kind = image.anim ? 'animated' : 'static';
      const thumbnail = await this.thumbnails.read(image);
      if (thumbnail === null) {
        content.push({
          type: 'text',
          text: `Image ${index} (${image.name}, ${kind}): thumbnail unavailable.`,
        });
        continue;
      }
      content.push({
        type: 'text',
        text: `Image ${index} (${image.name}, ${kind}) thumbnail:`,
      });
      content.push({
        type: 'image',
        data: thumbnail.data.toString('base64'),
        mimeType: thumbnail.mimeType,
      });
    }

    if (images.length > MAX_IMAGES) {
      content.push({
        type: 'text',
        text: `Only the first ${MAX_IMAGES} of ${images.length} images are shown.`,
      });
    }
    return { content };
  }
}
