import { GeoLocation } from '@app/types/location.type';

export class ToggleAnimatedImages {
   static readonly type = '[Settings] Toggle Animated Images';
}

export class SetAnimatedImagesEnabled {
   static readonly type = '[Settings] Set Animated Images Enabled';

   constructor(public readonly enabled: boolean) {}
}

export class ToggleHeaderFlow {
   static readonly type = '[Settings] Toggle Header Flow';
}

export class SetHeaderFlowEnabled {
   static readonly type = '[Settings] Set Header Flow Enabled';

   constructor(public readonly enabled: boolean) {}
}

export class SetThreadSearchLimit {
   static readonly type = '[Settings] Set Thread Search Limit';

   constructor(public readonly limit: number) {}
}

export class ToggleStatBulkToggles {
   static readonly type = '[Settings] Toggle Stat Bulk Toggles';
}

export class ToggleSunTimes {
   static readonly type = '[Settings] Toggle Sun Times';
}

export class SetSunLocation {
   static readonly type = '[Settings] Set Sun Location';

   constructor(public readonly location: GeoLocation) {}
}
