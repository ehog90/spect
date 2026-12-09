/**
 * Readers for JSON values (tool inputs, tool results) with the semantics of the .NET chat's `JsonElement` checks: a
 * string or number counts as text, `TryGetInt32` accepts whole numbers in the Int32 range, `TryGetDouble` any
 * number. A value of another type reads as absent (where .NET would throw on a non-number, see the port notes).
 */

export type JsonObject = Record<string, unknown>;

export const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `value.ToString().Trim()` of a string or number value, or null when it is empty or of another type. */
export const scalarText = (value: unknown): string | null => {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }
  const text = String(value).trim();
  return text.length > 0 ? text : null;
};

/** The scalar text of a property of an object, or null. */
export const propertyText = (element: unknown, name: string): string | null =>
  isObject(element) && Object.hasOwn(element, name)
    ? scalarText(element[name])
    : null;

/** `TryGetInt32`: a whole number in the Int32 range. */
export const tryInt32 = (value: unknown): number | null =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= -2_147_483_648 &&
  value <= 2_147_483_647
    ? value
    : null;

/** `TryGetDouble`: any finite number. */
export const tryDouble = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** The property when present (any value, null included), else undefined. */
export const property = (element: unknown, name: string): unknown =>
  isObject(element) && Object.hasOwn(element, name) ? element[name] : undefined;

export const hasProperty = (element: unknown, name: string): boolean =>
  isObject(element) && Object.hasOwn(element, name);

/** `string.Trim()` of .NET: Unicode white space (JS trim is the same set for practical purposes). */
export const isBlank = (value: string | null | undefined): boolean =>
  !value || value.trim().length === 0;
