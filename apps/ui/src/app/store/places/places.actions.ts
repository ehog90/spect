export class SetPlacesHours {
   static readonly type = '[Places] Set Hours';

   constructor(public readonly hours: number) {}
}

export class TogglePlacesForum {
   static readonly type = '[Places] Toggle Forum';

   constructor(public readonly forumId: string) {}
}

export class SetPlacesMinZoom {
   static readonly type = '[Places] Set Min Zoom';

   constructor(public readonly minZoom: number) {}
}
