export class ToggleDerefererForDisqus {
   static readonly type = '[Generic] Toggle Dereferer For Disqus';
}

export class ToggleDerefererForExternal {
   static readonly type = '[Generic] Set Dereferer For External';
}

export class SetTheme {
   static readonly type = '[Generic] Set Theme';

   constructor(public readonly theme: 'dark-style' | 'light-style') {}
}
