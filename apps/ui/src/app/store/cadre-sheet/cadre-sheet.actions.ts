export class SetCadreSheetPosterDays {
   static readonly type = '[CadreSheet] Set Poster Days';

   constructor(public readonly days: number) {}
}

export class SetCadreSheetWordCloudDays {
   static readonly type = '[CadreSheet] Set Word Cloud Days';

   constructor(public readonly days: number) {}
}
