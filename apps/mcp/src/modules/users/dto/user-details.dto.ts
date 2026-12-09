import * as z from 'zod';

import { normalizeDotnetDateTime } from '../../dates/utils/dotnet-date-format';
import type {
  WorkerUser,
  WorkerUserBlock,
} from '../services/user-worker-client.service';

export const LastKnownName = z
  .object({
    displayName: z
      .string()
      .nullable()
      .describe(
        'Display name shown on Disqus. For the custom name entry this is the custom name itself, which takes priority over the Disqus names.',
      ),
    userName: z
      .string()
      .nullable()
      .describe(
        'Disqus username (handle). Null for the custom name entry or when unknown.',
      ),
  })
  .describe('A name a Disqus user has been known by.');

export type LastKnownName = z.infer<typeof LastKnownName>;

export const DisqusBlock = z
  .object({
    type: z
      .string()
      .nullable()
      .describe(
        'Block type: SMALL, MEDIUM, LARGE or MEGA (MEGA never expires). In Hungarian: SMALL is kisblokk, MEDIUM is középblokk, LARGE is nagyblokk, MEGA is megablokk; use these names when answering in Hungarian.',
      ),
    since: z
      .string()
      .nullable()
      .describe('When the block started, ISO 8601. Null when unknown.'),
    until: z
      .string()
      .nullable()
      .describe(
        'When the block expires, ISO 8601. Null for an indefinite (MEGA) block.',
      ),
  })
  .describe('The Disqus block of a user.');

export type DisqusBlock = z.infer<typeof DisqusBlock>;

const NAMING =
  'Name the user like this: when CustomName is set, "CustomName (DisqusName)"; otherwise, when OtherNames is set, "the OtherNames entry that matched the searched name, or the first one (DisqusName)"; otherwise just DisqusName. DisqusName is the name the user chose on Disqus, not a former name. Leave out the brackets when they would repeat the name. In Hungarian: CustomName is "SPECT-es név", DisplayName is "főelnevezés", OtherNames are "egyéb ismert nevek", Label is "gyűjtőcímke"; use these terms when answering in Hungarian.';

export const UserDetails = z
  .object({
    userId: z.string().describe('Disqus user ID.'),
    displayName: z
      .string()
      .nullable()
      .describe(
        'Main name of the user: the custom name when set, otherwise the first of the other names, otherwise the Disqus name. Hungarian: főelnevezés. Null when unknown.',
      ),
    disqusName: z
      .string()
      .nullable()
      .describe(
        'The name the user chose on Disqus (the most recent Disqus display name). Shown in brackets after the custom name or the other name; the name to use when neither is set. Null when unknown.',
      ),
    status: z
      .string()
      .nullable()
      .describe(
        'Account status as recorded in the user cache: ALIVE or DELETED. In Hungarian: ALIVE is aktív, DELETED is törölt; use these names when answering in Hungarian. Null when unknown.',
      ),
    disqusBlocked: DisqusBlock.nullable().describe(
      'The active Disqus block of the user. Null when the user is not blocked.',
    ),
    label: z
      .string()
      .nullable()
      .describe(
        'Free-form label assigned to the user (Hungarian: gyűjtőcímke). Null when none is set.',
      ),
    customName: z
      .string()
      .nullable()
      .describe(
        "Custom name assigned to the user (Hungarian: SPECT-es név). When set, it is the user's name, followed by DisqusName in brackets. Null when none is set.",
      ),
    otherNames: z
      .array(z.string())
      .nullable()
      .describe(
        "Other names the user goes by (Hungarian: egyéb ismert nevek), most important first. Search also matches them. When no custom name is set, the entry that matched the searched name (or the first one) is the user's name, followed by DisqusName in brackets. Null when the user has none.",
      ),
    lastKnownNames: z
      .array(LastKnownName)
      .describe(
        'Names the user is known by, in order of priority: the custom name (if set), the other names, then the names reported by Disqus. The first one is the name to use. Disqus names are not former names of the user.',
      ),
  })
  .describe(`Details of a Disqus user from the user cache. ${NAMING}`);

export type UserDetails = z.infer<typeof UserDetails>;

const isBlank = (value: string | null | undefined): boolean =>
  value == null || value.trim().length === 0;

const dotnetDateTime = (value: string | null): string | null =>
  value === null ? null : normalizeDotnetDateTime(value);

const toDisqusBlock = (block: WorkerUserBlock | null): DisqusBlock | null =>
  block === null
    ? null
    : {
        type: block.type,
        since: dotnetDateTime(block.since),
        until: dotnetDateTime(block.until),
      };

/** The custom name, the other names, then the Disqus names, without repeating a display name. */
export const orderNames = (
  customName: string | null,
  otherNames: string[],
  knownNames: LastKnownName[],
): LastKnownName[] => {
  const names: LastKnownName[] = [];
  if (!isBlank(customName)) {
    names.push({ displayName: customName, userName: null });
  }
  for (const other of otherNames) {
    if (!names.some((name) => name.displayName === other)) {
      names.push({ displayName: other, userName: null });
    }
  }
  // Checked against the list as it grows, as List.AddRange over a lazy filter did.
  for (const known of knownNames) {
    if (
      !names.some(
        (name) =>
          name.userName === null && name.displayName === known.displayName,
      )
    ) {
      names.push(known);
    }
  }
  return names;
};

/** Name priority: the custom name, then the other names, then the names Disqus reported. */
export const toUserDetails = (user: WorkerUser): UserDetails => {
  const knownNames = user.lastKnownNames.map((name) => ({
    displayName: name.displayName,
    userName: name.userName,
  }));
  const customName = isBlank(user.customName) ? null : user.customName;
  const otherNames = [
    ...new Set(
      (user.otherNames ?? [])
        .filter((name) => !isBlank(name))
        .map((name) => name.trim()),
    ),
  ];
  const ordered = orderNames(customName, otherNames, knownNames);
  // The field may be missing for a user: then it stays null instead of becoming an empty array.
  const displayName = ordered[0]?.displayName ?? null;
  const disqusName =
    knownNames.map((name) => name.displayName).find((name) => !isBlank(name)) ??
    knownNames.map((name) => name.userName).find((name) => !isBlank(name)) ??
    null;
  return {
    userId: user.userId,
    displayName,
    disqusName,
    status: user.status,
    disqusBlocked: toDisqusBlock(user.disqusBlocked),
    label: user.label,
    customName,
    otherNames: otherNames.length > 0 ? otherNames : null,
    lastKnownNames: ordered,
  };
};
