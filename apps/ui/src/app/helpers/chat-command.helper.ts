import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type {
   ChatCommand,
   ChatMention,
   ChatPrompt,
   CommandParamsSpec,
   ComposerContext,
   ForumMention,
   HighlightPart,
   MentionKind,
   UserMention,
} from '@app/types/chat.type';

/**
 * The composer's slash commands and `@` mentions: what the caret is in, what the menu offers, and what a message with
 * a command looks like when it is sent. No Angular here, so the rules stay in one readable place.
 */

/** The argument a mention fills in, by what it picks. */
const MENTION_ARGUMENTS: Record<MentionKind, string> = { user: 'userId', forum: 'forumId' };
/**
 * Characters after `@` before the menu searches. Users need a few; the forums are few, so their menu lists them all
 * right after the `@`.
 */
export const MENTION_MIN_CHARS: Record<MentionKind, number> = { user: 2, forum: 0 };
/** A name is rarely longer; past this the `@` is taken for plain text (an e-mail address, a quote). */
const MENTION_MAX_CHARS = 40;

type PromptMeta = { label: string; icon: IconName };

/** Hungarian labels for the commands this UI knows; the MCP server's own descriptions are English. */
const PROMPT_META: Record<string, PromptMeta> = {
   user: { label: 'Felhasználó kiválasztása', icon: 'user' },
   forum: { label: 'Fórum kiválasztása', icon: 'landmark' },
   last_active_users: { label: 'Legutóbb aktív felhasználók', icon: 'users' },
   last_active_threads: { label: 'Legutóbb aktív szálak', icon: 'fire' },
};

/** Commands whose arguments are picked with buttons above the field (the backend's defaults are picked first). */
const COMMAND_PARAMS: Record<string, CommandParamsSpec> = {
   last_active_threads: {
      params: [
         {
            name: 'hours',
            label: 'Időablak',
            icon: 'clock',
            options: [
               { value: '1', label: '1 óra' },
               { value: '6', label: '6 óra' },
               { value: '24', label: '24 óra' },
               { value: '72', label: '3 nap' },
               { value: '168', label: '7 nap' },
            ],
            initial: '24',
            describe: (_, label) => `elmúlt ${label}`,
         },
         {
            name: 'count',
            label: 'Darab',
            icon: 'list-ol',
            options: ['10', '25', '50', '100'].map((value) => ({ value, label: value })),
            initial: '10',
            describe: (value) => `${value} szál`,
         },
      ],
      textArgument: 'search',
      placeholder: 'Szűrés a címre (nem kötelező)…',
   },
   last_active_users: {
      params: [
         {
            name: 'forumId',
            label: 'Fórum',
            icon: 'layer-group',
            options: 'forums',
            initial: '',
            describe: (value, label) => (value ? label : 'minden fórum'),
         },
         {
            name: 'count',
            label: 'Darab',
            icon: 'list-ol',
            options: ['5', '10', '25', '50'].map((value) => ({ value, label: value })),
            initial: '10',
            describe: (value) => `${value} fő / fórum`,
         },
      ],
      textArgument: null,
      placeholder: 'Mehet…',
   },
};

/** The parameter bar of a command; `null` for commands without one. */
export function commandParamsSpec(prompt: ChatPrompt | null): CommandParamsSpec | null {
   return (prompt && COMMAND_PARAMS[prompt.name]) || null;
}

/** The values a command's parameter bar starts with. */
export function initialParams(spec: CommandParamsSpec): Record<string, string> {
   return Object.fromEntries(spec.params.map((param) => [param.name, param.initial]));
}

export function promptLabel(prompt: ChatPrompt): string {
   return PROMPT_META[prompt.name]?.label ?? prompt.title ?? prompt.name;
}

export function promptIcon(prompt: ChatPrompt): IconName {
   return PROMPT_META[prompt.name]?.icon ?? 'terminal';
}

/** The second line of a command in the menu: the English description for unknown commands, else the arguments. */
export function promptHint(prompt: ChatPrompt): string | null {
   const kind = mentionKind(prompt);
   if (kind === 'user') return '@név – a felhasználót a listából választod';
   if (kind === 'forum') return '@név – a fórumot a listából választod';
   const spec = commandParamsSpec(prompt);
   if (spec) {
      const labels = spec.params.map((param) => param.label.toLowerCase());
      if (spec.textArgument) labels.push('szűrés');
      return `Választható: ${labels.join(', ')}`;
   }
   const args = prompt.arguments.map((a) => `${a.name}=…`).join(' ');
   if (PROMPT_META[prompt.name]) return args ? `Nem kötelező: ${args}` : null;
   return prompt.description ?? (args || null);
}

/**
 * What the command's `@` mention picks: a user for `/user` (a `userId` argument), a forum for `/forum` (a `forumId`
 * argument); `null` when it takes none. Commands with a parameter bar pick their forum there instead.
 */
export function mentionKind(prompt: ChatPrompt | null): MentionKind | null {
   if (!prompt || COMMAND_PARAMS[prompt.name]) return null;
   const names = new Set(prompt.arguments.map((a) => a.name));
   if (names.has(MENTION_ARGUMENTS.user)) return 'user';
   if (names.has(MENTION_ARGUMENTS.forum)) return 'forum';
   return null;
}

/** The command is filled from an `@` mention (`/user`, `/forum`). */
export function takesMention(prompt: ChatPrompt | null): boolean {
   return mentionKind(prompt) !== null;
}

/** Lower case without accents, one character for one ("Présház" → "preshaz"), so positions still line up. */
function fold(text: string): string {
   return Array.from(text, (c) => {
      const plain = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      return plain.length === 1 ? plain : c;
   }).join('');
}

/** The forums whose name or ID contains the typed text, ignoring case and accents; those starting with it first. */
export function matchForums(forums: readonly ForumMention[], query: string): ForumMention[] {
   const q = fold(query.trim());
   if (!q) return [...forums];
   const hits = forums.filter((f) => fold(f.name).includes(q) || fold(f.forumId).includes(q));
   const starts = hits.filter((f) => fold(f.name).startsWith(q));
   return [...starts, ...hits.filter((f) => !starts.includes(f))];
}

/** Commands whose name starts with the typed text first, then those that only contain it. */
export function matchPrompts(prompts: readonly ChatPrompt[], query: string): ChatPrompt[] {
   const q = query.toLowerCase();
   const starts = prompts.filter((p) => p.name.toLowerCase().startsWith(q));
   const contains = prompts.filter(
      (p) =>
         !starts.includes(p) &&
         (p.name.toLowerCase().includes(q) || promptLabel(p).toLowerCase().includes(q)),
   );
   return [...starts, ...contains];
}

export function composerContext(
   draft: string,
   caret: number,
   command: ChatPrompt | null,
   mention: ChatMention | null,
): ComposerContext {
   const before = draft.slice(0, caret);
   if (!command) {
      // Only the first word, and only before anything else is typed after it.
      const slash = /^\/([\w-]*)$/.exec(before);
      if (slash && !/\s/.test(draft.slice(caret, caret + 1))) return { kind: 'command', query: slash[1] };
      return { kind: 'none' };
   }
   if (!takesMention(command) || mention) return { kind: 'none' };
   const at = /(?:^|\s)@([^@\n]*)$/.exec(before);
   if (!at || at[1].length > MENTION_MAX_CHARS) return { kind: 'none' };
   return { kind: 'mention', query: at[1], start: before.length - at[1].length - 1 };
}

/**
 * A command typed out in full and followed by a space (`/user `) becomes a chip, as if it was picked from the menu.
 * Returns the command and the text after it.
 */
export function typedCommand(
   draft: string,
   prompts: readonly ChatPrompt[] | null,
): { prompt: ChatPrompt; rest: string } | null {
   const match = /^\/([\w-]+)\s/.exec(draft);
   if (!match || !prompts) return null;
   const prompt = prompts.find((p) => p.name.toLowerCase() === match[1].toLowerCase());
   return prompt ? { prompt, rest: draft.slice(match[0].length) } : null;
}

/** `key=value` (or `key:value`) words of the text that name an argument of the command; every value a string. */
function commandArguments(prompt: ChatPrompt, text: string): Record<string, string> {
   const names = new Map(prompt.arguments.map((a) => [a.name.toLowerCase(), a.name]));
   const args: Record<string, string> = {};
   for (const [, key, value] of text.matchAll(/(\w+)[=:](\S+)/g)) {
      const name = names.get(key.toLowerCase());
      if (name) args[name] = value;
   }
   return args;
}

/** "Paulina (Pauli88)", the way the chat names a user; just the Disqus name when there is no other. */
function mentionName(mention: UserMention): string {
   const disqus = mention.disqusName;
   return disqus && disqus !== mention.name ? `${mention.name} (${disqus})` : mention.name;
}

/** The request after a picked user or forum, named by ID the way the actions' messages name them. */
function mentionRequest(mention: ChatMention, text: string): string {
   return mention.kind === 'user'
      ? `„${mentionName(mention)}” (${mention.userId}) felhasználó: ${text}`
      : `A(z) „${mention.name}” (${mention.forumId}) fórum: ${text}`;
}

function mentionId(mention: ChatMention): string {
   return mention.kind === 'user' ? mention.userId : mention.forumId;
}

/**
 * The message and the command to send. `/user @Paulina` (or `/forum @Présház`) alone sends the command: the server
 * answers with the `userActions` (`forumActions`) card without asking Claude. With a request after the pick
 * ("/user @Paulina blokk") the command would drop that request, so the text goes to Claude as a plain message instead,
 * naming the user or forum by ID as the actions' messages do, so Claude does it right away without searching again.
 * Without a pick the text goes as typed ("/user paulina"), and Claude finds the user or forum itself.
 */
export function buildCommandMessage(
   prompt: ChatPrompt,
   mention: ChatMention | null,
   rest: string,
   picked: Record<string, string> = {},
   forumName: (forumId: string) => string = (forumId) => forumId,
): { message: string; command: ChatCommand | null } {
   const text = rest.trim();
   const tail = text ? ` ${text}` : '';
   const spec = commandParamsSpec(prompt);
   if (spec) return buildParamsMessage(prompt, spec, text, picked, forumName);
   const kind = mentionKind(prompt);
   if (kind) {
      if (!mention || mention.kind !== kind) return { message: `/${prompt.name}${tail}`, command: null };
      if (text) return { message: mentionRequest(mention, text), command: null };
      return {
         message: `/${prompt.name} @${mention.name}`,
         command: { prompt: prompt.name, arguments: { [MENTION_ARGUMENTS[kind]]: mentionId(mention) } },
      };
   }
   return {
      message: `/${prompt.name}${tail}`,
      command: { prompt: prompt.name, arguments: commandArguments(prompt, text) },
   };
}

/**
 * A command with a parameter bar: the picked values (empty ones left out) and the typed text as `textArgument`.
 * The message reads as the choices: "/last_active_threads elmúlt 48 óra · 25 szál · „választás”".
 */
function buildParamsMessage(
   prompt: ChatPrompt,
   spec: CommandParamsSpec,
   text: string,
   picked: Record<string, string>,
   forumName: (forumId: string) => string,
): { message: string; command: ChatCommand } {
   const values = { ...initialParams(spec), ...picked };
   const args: Record<string, string> = {};
   const parts: string[] = [];
   for (const param of spec.params) {
      const value = values[param.name] ?? '';
      if (value) args[param.name] = value;
      const label =
         param.options === 'forums'
            ? forumName(value)
            : (param.options.find((option) => option.value === value)?.label ?? value);
      parts.push(param.describe(value, label));
   }
   if (spec.textArgument && text) {
      args[spec.textArgument] = text;
      parts.push(`„${text}”`);
   }
   return {
      message: `/${prompt.name} ${parts.join(' · ')}`,
      command: { prompt: prompt.name, arguments: args },
   };
}

/** A sent message's leading slash command, to show it as a chip in the bubble. */
export function splitCommand(text: string): { command: string; rest: string } | null {
   const match = /^(\/[\w-]+)(?=\s|$)/.exec(text);
   return match ? { command: match[1], rest: text.slice(match[1].length) } : null;
}

/** The text cut around the first occurrence of the query, ignoring case and accents, to bold what was typed. */
export function highlight(text: string, query: string): HighlightPart[] {
   const q = query.trim();
   const index = q ? fold(text).indexOf(fold(q)) : -1;
   if (index < 0) return [{ text, match: false }];
   return [
      { text: text.slice(0, index), match: false },
      { text: text.slice(index, index + q.length), match: true },
      { text: text.slice(index + q.length), match: false },
   ].filter((part) => part.text);
}
