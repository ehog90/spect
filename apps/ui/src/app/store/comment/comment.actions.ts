export class SetMaxComments {
   static readonly type = '[Comment] Set Max Comments';

   constructor(public readonly maxComments: number) {}
}

export class SetMaxHours {
   static readonly type = '[Comment] Set Max Hours';

   constructor(public readonly maxHours: number) {}
}
