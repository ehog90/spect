export class ToggleAnimatedImages {
   static readonly type = '[Settings] Toggle Animated Images';
}

export class SetAnimatedImagesEnabled {
   static readonly type = '[Settings] Set Animated Images Enabled';

   constructor(public readonly enabled: boolean) {}
}
