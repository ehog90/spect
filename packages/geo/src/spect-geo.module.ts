import { Logger, Module } from '@nestjs/common';

import { ChainedGeocoder } from './geocoders/chained-geocoder';
import {
  GEOCODER_FACTORIES,
  parseGeocoderNames,
} from './geocoders/geocoder-factories';

/** Injection token of the app's `Geocoder`. */
export const GEOCODER = Symbol('GEOCODER');

/** Provides `GEOCODER`: the geocoders of the GEOCODERS environment variable, in their order of precedence. */
@Module({
  providers: [
    {
      provide: GEOCODER,
      useFactory: () => {
        const names = parseGeocoderNames(process.env.GEOCODERS);
        new Logger('Geocoding').log(
          `Geocoders in order of precedence: ${names.join(', ')}`,
        );
        return new ChainedGeocoder(
          names.map((name) => GEOCODER_FACTORIES[name]()),
        );
      },
    },
  ],
  exports: [GEOCODER],
})
export class SpectGeoModule {}
