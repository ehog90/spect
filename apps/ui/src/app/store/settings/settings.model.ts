import { GeoLocation } from '@app/types/location.type';

export type SettingsStateModel = {
   animatedImagesEnabled: boolean;
   headerFlowEnabled: boolean;
   threadSearchLimit: number;
   statBulkTogglesEnabled: boolean;
   sunTimesEnabled: boolean;
   sunLocation: GeoLocation;
};
