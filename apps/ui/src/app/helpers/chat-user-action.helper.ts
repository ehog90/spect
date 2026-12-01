import type {
   UserActionForm,
   UserActionId,
   UserActionParam,
   UserActionParamOption,
   UserActionsBlock,
} from '@app/types/chat.type';

/** Numeric chips whose message text is the number itself. */
function numbers(values: number[], unit = ''): UserActionParamOption[] {
   return values.map((v) => ({ value: String(v), label: unit ? `${v} ${unit}` : String(v), text: String(v) }));
}

function count(defaultValue: number, values: number[]): UserActionParam {
   return { key: 'limit', label: 'Darab', options: numbers(values), default: String(defaultValue) };
}

function wordCloudDays(defaultValue: number): UserActionParam {
   return { key: 'days', label: 'Időszak', options: numbers([1, 3, 7, 14, 30, 90], 'nap'), default: String(defaultValue) };
}

/** The look-back of the vote actions; the vote tools allow at most 31 days. */
const PERIOD: UserActionParam = {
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

function wordCloud(defaultDays: number): UserActionForm {
   return {
      label: 'Szófelhő',
      params: [wordCloudDays(defaultDays)],
      message: (who, t) => `Mutasd ${who} ${t['days']} napos szófelhőjét.`,
   };
}

/**
 * The parameters of the `/user` actions that take any. The messages keep the wording of the server's ones, with the
 * picked values in them; Claude reads them like a typed request. Actions not listed here (cadre sheet, heatmap, the
 * Disqus block, whose type is picked on the card that follows) are sent with the server's message.
 */
export const USER_ACTION_FORMS: Partial<Record<UserActionId, UserActionForm>> = {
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
      message: (who, t) => `Mutasd ${who} utolsó ${t['limit']} ${t['kind']}képét.`,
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
      message: (who, t) => `Mutasd ${who} csúszóablakos szófelhőjét ${t['days']} napos ablakkal${t['offset']}.`,
   },
   lastComments: {
      params: [count(20, [10, 20, 50, 100])],
      message: (who, t) => `Mutasd ${who} utolsó ${t['limit']} kommentjét.`,
   },
   lastRegorings: {
      params: [count(20, [10, 20, 50, 100])],
      message: (who, t) => `Mutasd ${who} utolsó ${t['limit']} regorozását.`,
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
      message: (who, t) => `Mit ${t['vote']} ${who} az elmúlt ${t['period']}?`,
   },
   votesReceived: {
      label: 'Kapott szavazatok',
      params: [PERIOD],
      message: (who, t) => `Hány upvote-ot és downvote-ot kapott ${who} az elmúlt ${t['period']}, és kitől?`,
   },
   voteBalance: {
      label: 'Szavazatmérleg',
      params: [PERIOD],
      message: (who, t) => `Mutasd ${who} adott és kapott szavazatait az elmúlt ${t['period']} egymás mellett.`,
   },
};

/** The user as the server's action messages name them. */
export function userActionWho(block: Pick<UserActionsBlock, 'name' | 'userId'>): string {
   return `a(z) „${block.name}” (${block.userId}) felhasználó`;
}

/** The defaults of a form, by parameter key. */
export function userActionDefaults(form: UserActionForm): Record<string, string> {
   return Object.fromEntries(form.params.map((p) => [p.key, p.default]));
}

/** The message of a form with the picked values (by key); a missing or unknown value falls back to the default. */
export function userActionMessage(
   form: UserActionForm,
   block: Pick<UserActionsBlock, 'name' | 'userId'>,
   values: Readonly<Record<string, string>>,
): string {
   const texts = Object.fromEntries(
      form.params.map((p) => {
         const option =
            p.options.find((o) => o.value === values[p.key]) ?? p.options.find((o) => o.value === p.default);
         return [p.key, option?.text ?? ''];
      }),
   );
   return form.message(userActionWho(block), texts);
}
