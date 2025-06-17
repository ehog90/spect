export class ToggleEnableInactiveForums {
   static readonly type = '[Search] Toggle Inactive Forums';

   constructor(public readonly enableInactiveForums: boolean) {}
}
