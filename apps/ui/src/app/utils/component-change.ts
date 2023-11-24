export type ComponentChange<T, P extends keyof T> = {
   previousValue: T[P];
   currentValue: T[P];
   firstChange: boolean;
};

export type ComponentChanges<T> = {
   [P in keyof T]?: ComponentChange<T, P>;
};

export function isSoloChange<T>(changes: ComponentChanges<T>, key: keyof T): boolean {
   return Object.keys(changes).length === 1 && changes[key] != null;
}
