export class SetMediaDetailsVisibility {
   static readonly type = '[Media] Set Media Details Visibility';

   constructor(public readonly mediaDetailsVisibility: boolean) {}
}
