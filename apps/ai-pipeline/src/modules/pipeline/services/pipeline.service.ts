import { cleanCommentText } from '@ehog90/spect-geo';
import { Inject, Injectable } from '@nestjs/common';

import type { CommentMessage } from '../types/comment-message';
import {
  PIPELINE_STEPS,
  type PipelineComment,
  type PipelineStep,
} from '../types/pipeline-step';
import { EnabledForums } from './enabled-forums.service';

/** Which comments go through which steps. */
@Injectable()
export class PipelineService {
  private readonly byName: ReadonlyMap<string, PipelineStep>;

  constructor(
    @Inject(PIPELINE_STEPS) private readonly steps: PipelineStep[],
    private readonly forums: EnabledForums,
  ) {
    this.byName = new Map(steps.map((step) => [step.name, step]));
  }

  /** The step of a name; undefined for a step that is not in this version. */
  step(name: string): PipelineStep | undefined {
    return this.byName.get(name);
  }

  /**
   * The cleaned text of a comment and the steps to run on it. Null for a comment whose forum has no step switched on,
   * one with no text, and one on which every switched on step has run already.
   */
  async toRun(comment: CommentMessage | null): Promise<PipelineComment | null> {
    const commentId = comment?.commentBody?.disqusId;
    if (!commentId || !comment.forumId) {
      return null;
    }
    const enabled = this.forums.stepsOf(comment.forumId);
    const candidates = this.steps.filter((step) => enabled.has(step.name));
    if (candidates.length === 0) {
      return null;
    }
    const text = cleanCommentText(comment.commentBody?.message?.raw);
    if (text === null) {
      return null;
    }
    const pending = await Promise.all(
      candidates.map((step) => step.isPending(commentId)),
    );
    const steps = candidates.filter((_, i) => pending[i]);
    return steps.length > 0 ? { commentId, text, steps } : null;
  }
}
