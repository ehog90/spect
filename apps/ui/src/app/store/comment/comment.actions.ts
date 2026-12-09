export class SetMaxHours {
   static readonly type = '[Comment] Set Max Hours';

   constructor(public readonly maxHours: number) {}
}
