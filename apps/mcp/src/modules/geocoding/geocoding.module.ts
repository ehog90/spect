import { SpectGeoModule } from '@ehog90/spect-geo';
import { Module } from '@nestjs/common';

import { GeocodingTools } from './tools/geocoding.tools';

/** geocode_place and geocode_places, with the shared geocoders (GEOCODERS). */
@Module({
  imports: [SpectGeoModule],
  providers: [GeocodingTools],
})
export class GeocodingModule {}
