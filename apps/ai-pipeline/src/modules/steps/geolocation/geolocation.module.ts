import { SpectDbModule } from '@ehog90/spect-db';
import { SpectGeoModule } from '@ehog90/spect-geo';
import { Module } from '@nestjs/common';

import { ClaudeModule } from '../../claude/claude.module';
import { GeolocationStep } from './services/geolocation-step.service';

/** The geolocation step: the places named in the comments, geocoded, in the comments' `geo` field. */
@Module({
  imports: [ClaudeModule, SpectDbModule, SpectGeoModule],
  providers: [GeolocationStep],
  exports: [GeolocationStep],
})
export class GeolocationModule {}
