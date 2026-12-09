import Anthropic from '@anthropic-ai/sdk';
import { mongo, MongooseError } from 'mongoose';

import {
  BackendUnreachableError,
  McpError,
} from '../../mcp/services/spect-mcp-tools.service';

/** The edit asked for cannot be done (no conversation, or no such turn). The message is for the client. */
export class InvalidEditError extends Error {}

/** The request was cancelled (the client went away). */
export const isCancellation = (error: unknown, signal?: AbortSignal): boolean =>
  signal?.aborted === true ||
  error instanceof Anthropic.APIUserAbortError ||
  (error instanceof Error && error.name === 'AbortError');

const isMongoError = (error: unknown): boolean =>
  error instanceof mongo.MongoError || error instanceof MongooseError;

/** Messages for the client; null lets cancellations and unexpected errors propagate. */
export const errorMessage = (
  error: unknown,
  signal?: AbortSignal,
): string | null => {
  if (isCancellation(error, signal)) {
    return null;
  }
  if (error instanceof InvalidEditError) {
    return error.message;
  }
  if (error instanceof Anthropic.RateLimitError) {
    return 'Claude is rate limited right now. Try again in a minute.';
  }
  if (error instanceof Anthropic.InternalServerError) {
    return 'Claude is temporarily unavailable. Try again shortly.';
  }
  if (
    error instanceof Anthropic.APIConnectionError ||
    error instanceof BackendUnreachableError
  ) {
    return 'A backend service (Claude API, MCP server or Spect API) could not be reached.';
  }
  if (error instanceof Anthropic.APIError) {
    return `The Claude API rejected the request: ${error.message}`;
  }
  if (isMongoError(error)) {
    return 'The conversation store (MongoDB) could not be reached.';
  }
  // A slash command whose MCP prompt is unknown or got a bad argument.
  if (error instanceof McpError) {
    return `The command could not be run: ${error.message}`;
  }
  return null;
};
