import type { AiPipelineStepName } from '@ehog90/spect-entities';

/**
 * One step of the pipeline: a Claude call per comment with the step's prompt (`prompts/<name>.md`), and what is done
 * with the answer. The pipeline decides when a step runs (the forum has it switched on, `isPending` is true) and
 * calls Claude, at once or in a batch; the step only reads and stores the answer.
 *
 * To add a step: put its name into `AI_PIPELINE_STEPS` of `@ehog90/spect-entities`, write `prompts/<name>.md`, add a
 * module under `steps/<name>` with a service implementing this type, and list the service in `PIPELINE_STEPS` of
 * `pipeline.module.ts`.
 */
export type PipelineStep<R = unknown> = {
  readonly name: AiPipelineStepName;
  /**
   * True when the comment is saved and the step has not stored its result yet. Backfills publish old comments
   * again: those are skipped.
   */
  isPending(commentId: string): Promise<boolean>;
  /** The result in Claude's answer; null when the answer is not readable (the comment is retried). */
  parse(answer: string): R | null;
  /** The result stored when Claude refuses the comment, so it is not analysed again. */
  empty(): R;
  /** Stores the result. Throws when it cannot (the comment is retried); stores nothing then. */
  store(commentId: string, result: R): Promise<void>;
};

/** Injection token of the list of the steps. */
export const PIPELINE_STEPS = Symbol('PIPELINE_STEPS');

/** A comment to analyse: its cleaned text and the steps still to run on it. */
export type PipelineComment = {
  commentId: string;
  text: string;
  steps: PipelineStep[];
};
