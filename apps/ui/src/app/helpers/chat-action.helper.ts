import type {
   ChatActionForm,
   ChatActionParam,
   ChatActionParamOption,
   ChatActionTarget,
   ChatCardAction,
   ChatOutgoing,
   ForumActionId,
   ForumActionsBlock,
   UserActionId,
   UserActionsBlock,
} from '@app/types/chat.type';

/**
 * The parameters of the action cards (`/user`, `/forum`) and the messages built from them. The messages keep the
 * wording of the server's ones, with the picked values in them; Claude reads them like a typed request. Actions not
 * listed here are sent with the server's message (and command), as is.
 */

// #region Building blocks

/** Numeric chips whose message text is the number itself (or `text` of it). */
function numbers(values: number[], unit = '', text = (v: number) => String(v)): ChatActionParamOption[] {
   return values.map((v) => ({ value: String(v), label: unit ? `${v} ${unit}` : String(v), text: text(v) }));
}

function count(defaultValue: number, values: number[]): ChatActionParam {
   return { key: 'limit', label: 'Darab', options: numbers(values), default: String(defaultValue) };
}

function days(defaultValue: number, values = [1, 3, 7, 14, 30, 90]): ChatActionParam {
   return { key: 'days', label: 'Időszak', options: numbers(values, 'nap'), default: String(defaultValue) };
}

/** The look-back of the vote actions; the vote tools allow at most 31 days. */
const PERIOD: ChatActionParam = {
   key: 'period',
   label: 'Időszak',
   default: '24',
   options: [
      { value: '1', label: '1 óra', text: '1 órában' },
      { value: '6', label: '6 óra', text: '6 órában' },
      { value: '24', label: '24 óra', text: '24 órában' },
      { value: '72', label: '3 nap', text: '3 napban' },
      { value: '168', label: '7 nap', text: '7 napban' },
      { value: '744', label: '31 nap', text: '31 napban' },
   ],
};

// #endregion Building blocks

// #region /user

function wordCloud(defaultDays: number): ChatActionForm {
   return {
      label: 'Szófelhő',
      params: [days(defaultDays)],
      message: ({ who }, t) => `Mutasd ${who} ${t['days']} napos szófelhőjét.`,
   };
}

/** Actions not listed (cadre sheet, heatmap, the Disqus block, whose type is picked on the next card) go as is. */
export const USER_ACTION_FORMS: Partial<Record<UserActionId, ChatActionForm>> = {
   images: {
      params: [
         count(12, [6, 12, 24, 50, 100]),
         {
            key: 'kind',
            label: 'Fajta',
            default: 'ALL',
            options: [
               { value: 'ALL', label: 'Mind', text: '' },
               { value: 'STATIC', label: 'Állókép', text: 'álló' },
               { value: 'ANIMATED', label: 'Animált', text: 'animált ' },
            ],
         },
      ],
      message: ({ who }, t) => `Mutasd ${who} utolsó ${t['limit']} ${t['kind']}képét.`,
   },
   wordCloud1: wordCloud(1),
   wordCloud7: wordCloud(7),
   slidingWordCloud: {
      params: [
         { key: 'days', label: 'Ablak', options: numbers([1, 3, 5, 7, 14, 30], 'nap'), default: '5' },
         {
            key: 'offset',
            label: 'Visszafelé',
            default: 'max',
            options: [
               ...[7, 30, 90, 180].map((v) => ({
                  value: String(v),
                  label: `${v} nap`,
                  text: `, legfeljebb ${v} nappal visszacsúsztatható`,
               })),
               { value: 'max', label: 'Max.', text: '' },
            ],
         },
      ],
      message: ({ who }, t) =>
         `Mutasd ${who} csúszóablakos szófelhőjét ${t['days']} napos ablakkal${t['offset']}.`,
   },
   lastComments: {
      params: [count(20, [10, 20, 50, 100])],
      message: ({ who }, t) => `Mutasd ${who} utolsó ${t['limit']} kommentjét.`,
   },
   lastRegorings: {
      params: [count(20, [10, 20, 50, 100])],
      message: ({ who }, t) => `Mutasd ${who} utolsó ${t['limit']} regorozását.`,
   },
   // Asks for the comments to be processed, which is what makes Claude look for places in them (`maps` block).
   triangulation: {
      label: 'Háromszögelés',
      params: [days(7, [1, 3, 7, 14, 30])],
      message: ({ who }, t) =>
         `Dolgozd fel ${who} elmúlt ${t['days']} napi kommentjeit, és a bennük említett helyeket (utca, tér, település, ország) háromszögeld be a térképen.`,
   },
   votesCast: {
      label: 'Leadott szavazatok',
      params: [
         {
            key: 'vote',
            label: 'Szavazat',
            default: 'all',
            options: [
               { value: 'all', label: 'Mind', text: 'upvote-olt és downvote-olt' },
               { value: 'up', label: 'Upvote', text: 'upvote-olt' },
               { value: 'down', label: 'Downvote', text: 'downvote-olt' },
            ],
         },
         PERIOD,
      ],
      message: ({ who }, t) => `Mit ${t['vote']} ${who} az elmúlt ${t['period']}?`,
   },
   votesReceived: {
      label: 'Kapott szavazatok',
      params: [PERIOD],
      message: ({ who }, t) => `Hány upvote-ot és downvote-ot kapott ${who} az elmúlt ${t['period']}, és kitől?`,
   },
   voteBalance: {
      label: 'Szavazatmérleg',
      params: [PERIOD],
      message: ({ who }, t) => `Mutasd ${who} adott és kapott szavazatait az elmúlt ${t['period']} egymás mellett.`,
   },
};

/** The user as the server's action messages name them. */
export function userActionTarget(block: Pick<UserActionsBlock, 'name' | 'userId'>): ChatActionTarget {
   return { who: `a(z) „${block.name}” (${block.userId}) felhasználó`, name: block.name };
}

// #endregion /user

// #region /forum

function activityGraph(defaultDays: number): ChatActionForm {
   return {
      label: 'Aktivitási gráf',
      params: [days(defaultDays, [1, 3, 7, 14, 30])],
      message: ({ who }, t) => `Rajzold ki ${who} aktivitási gráfját az elmúlt ${t['days']} napra.`,
   };
}

export const FORUM_ACTION_FORMS: Partial<Record<ForumActionId, ChatActionForm>> = {
   activityGraph1: activityGraph(1),
   activityGraph7: activityGraph(7),
   // Runs `/last_active_users` without Claude: the message reads as the composer's parameter bar writes it.
   lastActiveUsers: {
      params: [
         {
            key: 'count',
            label: 'Darab',
            options: numbers([5, 10, 25, 50], '', (v) => `${v} fő / fórum`),
            default: '10',
         },
      ],
      message: ({ name }, t) => `/last_active_users ${name} · ${t['count']}`,
      command: (command, values) =>
         command && { ...command, arguments: { ...command.arguments, count: values['count'] } },
   },
   lastComments: {
      params: [count(20, [10, 20, 50, 100])],
      message: ({ who }, t) => `Mutasd ${who} utolsó ${t['limit']} kommentjét.`,
   },
   lastRegorings: {
      params: [count(20, [10, 20, 50, 100])],
      message: ({ who }, t) => `Mutasd ${who} utolsó ${t['limit']} regorozását.`,
   },
   // As for a user: processing the comments is what makes Claude look for places in them (`maps` block). A forum
   // writes far more than one user, so the period starts shorter.
   triangulation: {
      label: 'Háromszögelés',
      params: [days(1, [1, 3, 7, 14, 30])],
      message: ({ who }, t) =>
         `Dolgozd fel ${who} elmúlt ${t['days']} napi kommentjeit, és a bennük említett helyeket (utca, tér, település, ország) háromszögeld be a térképen.`,
   },
   newestThreads: {
      params: [count(10, [5, 10, 20, 50])],
      message: ({ who }, t) => `Mutasd ${who} ${t['limit']} legújabb szálát.`,
   },
};

/** The forum as the server's action messages name it. */
export function forumActionTarget(block: Pick<ForumActionsBlock, 'name' | 'forumId'>): ChatActionTarget {
   return { who: `a(z) „${block.name}” (${block.forumId}) fórum`, name: block.name };
}

// #endregion /forum

/** The defaults of a form, by parameter key. */
export function actionDefaults(form: ChatActionForm): Record<string, string> {
   return Object.fromEntries(form.params.map((p) => [p.key, p.default]));
}

/** A value of the form, or its default when it is missing or unknown. */
function pickedOption(param: ChatActionParam, values: Readonly<Record<string, string>>): ChatActionParamOption | null {
   return (
      param.options.find((o) => o.value === values[param.key]) ??
      param.options.find((o) => o.value === param.default) ??
      null
   );
}

/** The message (and command) of a form with the picked values, by key. */
export function actionOutgoing(
   form: ChatActionForm,
   action: ChatCardAction,
   target: ChatActionTarget,
   values: Readonly<Record<string, string>>,
): ChatOutgoing {
   const picked = Object.fromEntries(form.params.map((p) => [p.key, pickedOption(p, values)]));
   const texts = Object.fromEntries(Object.entries(picked).map(([key, option]) => [key, option?.text ?? '']));
   const chosen = Object.fromEntries(Object.entries(picked).map(([key, option]) => [key, option?.value ?? '']));
   const command = action.command ?? null;
   return {
      message: form.message(target, texts),
      command: form.command ? form.command(command, chosen) : command,
   };
}

/**
 * With a days picker, two buttons of fixed days (`wordCloud1` / `wordCloud7`, `activityGraph1` / `activityGraph7`)
 * are one action: the first of each pair stays, the second is dropped when the first is there.
 */
export function mergeActions<A extends ChatCardAction>(actions: readonly A[], pairs: [string, string][]): A[] {
   const ids = new Set(actions.map((a) => a.id));
   const dropped = new Set(pairs.filter(([keep]) => ids.has(keep)).map(([, drop]) => drop));
   return actions.filter((a) => !dropped.has(a.id));
}
