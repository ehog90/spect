import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { moduleMetadata, type Meta, type StoryObj } from '@storybook/angular';
import { Observable, delay, of, throwError } from 'rxjs';
import { UiTypeaheadComponent } from './ui-typeahead.component';

interface Person {
   id: string;
   name: string;
   detail: string;
}

const PEOPLE: Person[] = [
   { id: 'ada', name: 'Ada Lovelace', detail: 'ada.lovelace · analytical engine' },
   { id: 'alan', name: 'Alan Turing', detail: 'alan.turing · computable numbers' },
   { id: 'grace', name: 'Grace Hopper', detail: 'grace.hopper · COBOL' },
   { id: 'linus', name: 'Linus Torvalds', detail: 'linus.torvalds · kernel' },
   { id: 'margaret', name: 'Margaret Hamilton', detail: 'margaret.hamilton · Apollo guidance computer' },
   {
      id: 'long',
      name: 'Hubert Blaine Wolfeschlegelsteinhausenbergerdorff Sr. – an extraordinarily long display name that must be ellipsised',
      detail:
         'a-very-long-user-name-that-keeps-going-and-going-and-going · 1234567890123456789012345678901234567890',
   },
   { id: 'ken', name: 'Ken Thompson', detail: 'ken.thompson · unix' },
   { id: 'dennis', name: 'Dennis Ritchie', detail: 'dennis.ritchie · C' },
   { id: 'barbara', name: 'Barbara Liskov', detail: 'barbara.liskov · substitution principle' },
   { id: 'edsger', name: 'Edsger Dijkstra', detail: 'edsger.dijkstra · shortest path' },
   { id: 'tim', name: 'Tim Berners-Lee', detail: 'tim.berners-lee · the web' },
   { id: 'donald', name: 'Donald Knuth', detail: 'donald.knuth · TAOCP' },
];

const matches = (term: string): Person[] =>
   PEOPLE.filter((p) => p.name.toLowerCase().includes(term.toLowerCase()));

const fakeSearch =
   (latencyMs = 300) =>
   (term: string): Observable<Person[]> =>
      of(matches(term)).pipe(delay(latencyMs));

const ITEM_TEMPLATE = `
   <ng-template #item let-person="item">
      <div class="ui-typeahead-match">
         <span class="ui-typeahead-match__avatar">
            <fa-icon [icon]="['fas', 'user']" />
         </span>
         <span class="ui-typeahead-match__texts">
            <span class="ui-typeahead-match__title">{{ person.name }}</span>
            <span class="ui-typeahead-match__sub">{{ person.detail }}</span>
         </span>
      </div>
   </ng-template>
`;

const meta: Meta<UiTypeaheadComponent<Person>> = {
   title: 'UI/Typeahead',
   component: UiTypeaheadComponent,
   decorators: [moduleMetadata({ imports: [UiTypeaheadComponent, FaIconComponent] })],
   args: {
      placeholder: 'Keresés (pl. "a", "grace")',
      limit: 10,
      debounceMs: 300,
      clearOnSelect: true,
      panelWidth: null,
      icon: ['fas', 'user'],
   },
   argTypes: {
      icon: { control: 'object' },
      panelWidth: {
         control: 'text',
         description: '`null` = icon + input width; number = px; string = any CSS length',
      },
      selected: { action: 'selected' },
      search: { control: false },
      itemTemplate: { control: false },
   },
   render: (args) => ({
      props: { ...args, search: fakeSearch() },
      template: `
         <div style="max-width: 28rem">
            <regor-ui-typeahead
               [search]="search"
               [itemTemplate]="item"
               [icon]="icon"
               [placeholder]="placeholder"
               [limit]="limit"
               [debounceMs]="debounceMs"
               [clearOnSelect]="clearOnSelect"
               [panelWidth]="panelWidth"
               (selected)="selected($event)"
            />
            ${ITEM_TEMPLATE}
         </div>
      `,
   }),
};

export default meta;
type Story = StoryObj<UiTypeaheadComponent<Person>>;

/** Panel starts under the leading icon and is as wide as icon + input. Long rows are ellipsised. */
export const Default: Story = {};

/** Projected content lands between the input and the clear button; it is *not* part of the panel width. */
export const WithActions: Story = {
   render: (args) => ({
      props: { ...args, search: fakeSearch(), active: false },
      template: `
         <div style="max-width: 28rem">
            <regor-ui-typeahead
               [search]="search"
               [itemTemplate]="item"
               [icon]="icon"
               [placeholder]="placeholder"
               (selected)="selected($event)"
            >
               <button type="button" class="ui-typeahead__action ui-typeahead__action--text">Összes</button>
               <button
                  type="button"
                  class="ui-typeahead__action"
                  [class.active]="active"
                  (click)="active = !active"
                  aria-label="Inaktív"
               >
                  <fa-icon [icon]="['fas', 'skull-crossbones']" />
               </button>
            </regor-ui-typeahead>
            ${ITEM_TEMPLATE}
         </div>
      `,
   }),
};

/** The panel follows the host width, so in a narrow container long titles must truncate. */
export const NarrowContainer: Story = {
   render: (args) => ({
      props: { ...args, search: fakeSearch() },
      template: `
         <div style="max-width: 15rem">
            <regor-ui-typeahead
               [search]="search"
               [itemTemplate]="item"
               [icon]="icon"
               [placeholder]="placeholder"
               (selected)="selected($event)"
            />
            ${ITEM_TEMPLATE}
         </div>
      `,
   }),
   args: { placeholder: 'Keresés' },
};

/** Explicit panel width (here wider than the box). */
export const CustomPanelWidth: Story = {
   args: { panelWidth: '30rem' },
};

/** The spinner shows in the leading slot while the search is pending. */
export const SlowSearch: Story = {
   render: (args) => ({
      props: { ...args, search: fakeSearch(2500) },
      template: `
         <div style="max-width: 28rem">
            <regor-ui-typeahead
               [search]="search"
               [itemTemplate]="item"
               [icon]="icon"
               [placeholder]="placeholder"
               (selected)="selected($event)"
            />
            ${ITEM_TEMPLATE}
         </div>
      `,
   }),
};

/** Empty result set → frown icon, no panel. */
export const NoResults: Story = {
   args: { placeholder: 'Írj be valamit, ami nincs (pl. "zzz")' },
};

/** A failing search is treated as "no results". */
export const SearchError: Story = {
   render: (args) => ({
      props: { ...args, search: () => throwError(() => new Error('boom')) },
      template: `
         <div style="max-width: 28rem">
            <regor-ui-typeahead
               [search]="search"
               [itemTemplate]="item"
               [icon]="icon"
               [placeholder]="placeholder"
               (selected)="selected($event)"
            />
            ${ITEM_TEMPLATE}
         </div>
      `,
   }),
};

/** Near the bottom of the viewport the panel flips above the box. */
export const FlipsNearViewportBottom: Story = {
   render: (args) => ({
      props: { ...args, search: fakeSearch() },
      template: `
         <div style="max-width: 28rem; margin-top: 85vh">
            <regor-ui-typeahead
               [search]="search"
               [itemTemplate]="item"
               [icon]="icon"
               [placeholder]="placeholder"
               (selected)="selected($event)"
            />
            ${ITEM_TEMPLATE}
         </div>
      `,
   }),
   parameters: { layout: 'fullscreen' },
};
