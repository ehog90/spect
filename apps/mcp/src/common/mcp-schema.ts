import type {
  CallToolResult,
  ToolAnnotations,
} from '@modelcontextprotocol/server';
import * as z from 'zod';

/**
 * Output schema of a tool that returns a list. Structured content must be an object, so the list is
 * `{ result: [...] }` there, while the text block has the bare list (as the .NET server returned it).
 */
export const listOf = <T extends z.ZodType>(item: T) =>
  z.object({ result: z.array(item) });

/** The result of a tool with a {@link listOf} output schema. */
export const listResult = <T>(items: T[]): CallToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(items) }],
  structuredContent: { result: JSON.parse(JSON.stringify(items)) },
});

/** Annotations of a tool that only reads SPECT's own data. */
export const readOnly = (title: string): ToolAnnotations => ({
  title,
  readOnlyHint: true,
  idempotentHint: true,
  destructiveHint: false,
  openWorldHint: false,
});
