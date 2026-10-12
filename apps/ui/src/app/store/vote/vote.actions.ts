export class SetVoteDaysBack {
   static readonly type = '[Vote] Set Days Back';

   constructor(public readonly daysBack: number) {}
}
