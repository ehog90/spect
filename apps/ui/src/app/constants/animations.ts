import { animate, AUTO_STYLE, query, stagger, state, style, transition, trigger } from '@angular/animations';

export function accordionAnimations(time: number) {
   return [
      trigger('visibility', [
         state(
            'collapsed',
            style({
               height: '0px',
            }),
         ),
         state(
            'expanded',
            style({
               height: AUTO_STYLE,
            }),
         ),
         transition('expanded <=> collapsed', animate(`${time}ms ease-in`)),
         transition('collapsed => expanded', animate(`${time}ms ease-out`)),
      ]),
      trigger('chevronDir', [
         state(
            'collapsed',
            style({
               transform: 'rotate(180deg)',
            }),
         ),
         state(
            'expanded',
            style({
               transform: AUTO_STYLE,
            }),
         ),
         transition('expanded <=> collapsed', animate(`${time}ms ease-in`)),
         transition('collapsed => expanded', animate(`${time}ms ease-out`)),
      ]),
   ];
}

export const answerFadingAnimations = [
   trigger('visibility', [
      state(
         'collapsed',
         style({
            height: '0px',
            paddingBottom: '0',
         }),
      ),
      state(
         'expanded',
         style({
            height: AUTO_STYLE,
            paddingBottom: '3px',
         }),
      ),
      transition('expanded <=> collapsed', animate('500ms ease-in')),
      transition('collapsed => expanded', animate('500ms ease-out')),
   ]),
];

export const tileStaggeringAnimations = trigger('tileStagger', [
   transition('* => *', [
      query(':leave', [stagger(5, [animate('300ms', style({ opacity: 0, transform: 'rotateY(90deg)' }))])], {
         optional: true,
      }),
      query(':enter', [
         style({ opacity: 0, transform: 'rotateY(90deg)' }),
         stagger(5, [animate('300ms', style({ opacity: 1, transform: 'rotateY(0deg)' }))]),
      ]),
   ]),
]);

export const regoringArrivalAnimation = trigger('regoringArrival', [
   transition(':enter', [
      style({ opacity: 0, transform: 'translateY(-16px)' }),
      animate('400ms ease-out', style({ opacity: 1, transform: 'translateY(0)' })),
   ]),
]);
