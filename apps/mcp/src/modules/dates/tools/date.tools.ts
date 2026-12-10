import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { readOnly } from '../../../common/utils/mcp-schema';
import {
  convertToTimeZone,
  type DotnetDateTimeOffset,
  formatDateTimeOffset,
  getCulture,
  parseDateTimeOffset,
} from '../utils/dotnet-date-format';

/** Same default as the ianaTimeZoneId parameters of the API. */
const DEFAULT_TIME_ZONE = 'Europe/Budapest';

export const FormattedDate = z.object({
  formatted: z.string(),
  language: z.string(),
  format: z.string(),
  iso: z.string(),
});

/**
 * The formatted date: the localised text, the culture used (empty for the invariant culture), the pattern applied,
 * and the date as ISO 8601 after the time zone conversion.
 */
export type FormattedDate = z.infer<typeof FormattedDate>;

/** Converts the value to the time zone and formats it with the culture of the language; shared with get_user_block. */
export const formatDate = (
  value: DotnetDateTimeOffset,
  language: string | null | undefined,
  format: string | null | undefined,
  timeZone: string | null | undefined,
): FormattedDate => {
  let culture: ReturnType<typeof getCulture>;
  try {
    culture = getCulture(language);
  } catch {
    throw new ArgumentError(
      `Unknown language '${language}'. Use a BCP 47 tag such as hu or en-US.`,
    );
  }
  const zoneId =
    timeZone == null || timeZone.trim().length === 0
      ? DEFAULT_TIME_ZONE
      : timeZone.trim();
  let converted: DotnetDateTimeOffset;
  try {
    converted = convertToTimeZone(value, zoneId);
  } catch {
    throw new ArgumentError(
      `Unknown time zone '${zoneId}'. Use an IANA ID such as Europe/Budapest.`,
    );
  }
  const pattern = format == null || format.trim().length === 0 ? 'f' : format;
  let formatted: string;
  try {
    formatted = formatDateTimeOffset(converted, pattern, culture);
  } catch {
    throw new ArgumentError(`'${pattern}' is not a valid date format.`);
  }
  return {
    formatted,
    language: culture.name,
    format: pattern,
    iso: formatDateTimeOffset(converted, 'O', getCulture(null)),
  };
};

@Injectable()
export class DateTools {
  @Tool({
    name: 'format_date',
    title: 'Format an ISO date',
    description:
      'Convert an ISO 8601 date or date-time (as returned by the other tools) to a human-readable string in any format, localised to a language. ' +
      "Always pass the language of the user's prompt as language (for example hu for a Hungarian prompt), so month and day names come out in the language the user writes in.",
    inputSchema: z.object({
      isoDate: z
        .string()
        .describe(
          'ISO 8601 date or date-time, for example 2026-11-26T10:00:00Z. A value without an offset is read as UTC.',
        ),
      language: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'BCP 47 language tag of the prompt, for example hu, en, de or en-GB. Defaults to the invariant (English-like) culture.',
        ),
      format: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Output format: a .NET standard format (D long date, f long date with short time, g general, t short time, ...) or a custom pattern such as yyyy. MMMM d., dddd HH:mm. A single-letter custom pattern must be written with a leading %. Default: f.',
        ),
      timeZone: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'IANA time zone to convert to before formatting, for example Europe/Budapest. Defaults to Europe/Budapest.',
        ),
    }),
    outputSchema: FormattedDate,
    annotations: readOnly('Format an ISO date'),
  })
  formatDate(args: {
    isoDate: string;
    language: string | null;
    format: string | null;
    timeZone: string | null;
  }) {
    const value = parseDateTimeOffset(args.isoDate);
    if (!value) {
      throw new ArgumentError(
        'isoDate must be an ISO 8601 date or date-time, for example 2026-11-26T10:00:00Z.',
      );
    }
    return formatDate(value, args.language, args.format, args.timeZone);
  }
}
