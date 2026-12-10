import { Logger, Module } from '@nestjs/common';

import { ChainedGeocoder } from './geocoders/chained-geocoder';
import {
  GEOCODER_FACTORIES,
  parseGeocoderNames,
} from './geocoders/geocoder-factories';
import { GEOCODER, GeocodingTools } from './tools/geocoding.tools';

/** geocode_place and geocode_places, with the geocoders of GEOCODERS in their order of precedence. */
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
    GeocodingTools,
  ],
})
export class GeocodingModule {}
