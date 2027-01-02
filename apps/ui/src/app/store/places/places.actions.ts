export class SetPlacesHours {
   static readonly type = '[Places] Set Hours';

   constructor(public readonly hours: number) {}
}

export class TogglePlacesForum {
   static readonly type = '[Places] Toggle Forum';

   constructor(public readonly forumId: string) {}
}
