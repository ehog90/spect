export class SetHoursBackward {
   static readonly type = '[Main Screen] Set Hours Backward';
   constructor(public readonly hours: number) {}
}

export class SetMaxResults {
   static readonly type = '[Main Screen] Set Max Results';
   constructor(public readonly maxResults: number) {}
}

export class SetTodayOnly {
   static readonly type = '[Main Screen] SetToday Only';
   constructor(public readonly todayOnly: boolean) {}
}

export class SetSearch {
   static readonly type = '[Main Screen] Set Search String';
   constructor(public readonly search: string) {}
}
