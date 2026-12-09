import { Logger, Module } from '@nestjs/common';

import { ChainedGeocoder } from './chained-geocoder';
import { GEOCODER_FACTORIES, parseGeocoderNames } from './geocoders';
import { GEOCODER, GeocodingTools } from './geocoding.tools';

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
