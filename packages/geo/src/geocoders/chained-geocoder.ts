import { Logger } from '@nestjs/common';

import type { GeocodeResult, Geocoder } from './geocoder';

const DOWN_FOR_MS = 60_000;

/**
 * Tries the geocoders in the order of precedence (the GEOCODERS environment variable): the first one that finds the
 * place wins. The next geocoder is used when one fails (a rejection, for example the service is down) or finds
 * nothing. After a failure a geocoder is skipped for a minute, so a service that is down costs no failed request per
 * place. When every geocoder fails, the last failure is thrown; when none fails but none finds the place, the result
 * is empty.
 */
export class ChainedGeocoder implements Geocoder {
  private readonly logger = new Logger(ChainedGeocoder.name);
  /** Name -> time until which the geocoder is skipped. */
  private readonly downUntil = new Map<string, number>();

  constructor(
    private readonly geocoders: Geocoder[],
    private readonly now: () => number = Date.now,
  ) {}

  get name(): string {
    return this.geocoders.map((geocoder) => geocoder.name).join(',');
  }

  async search(
    query: string,
    countryCodes: string | null,
    language: string | null,
    limit: number,
  ): Promise<GeocodeResult[]> {
    let lastFailure: unknown;
    let failed = false;
    let tried = false;
    for (let i = 0; i < this.geocoders.length; i++) {
      const geocoder = this.geocoders[i];
      const isLast = i === this.geocoders.length - 1;
      // A geocoder that failed a moment ago is skipped, unless it is the only one left to try.
      const until = this.downUntil.get(geocoder.name);
      if (!(isLast && !tried) && until !== undefined && this.now() < until) {
        continue;
      }
      tried = true;
      try {
        const found = await geocoder.search(
          query,
          countryCodes,
          language,
          limit,
        );
        if (found.length > 0) {
          return found;
        }
      } catch (error) {
        lastFailure = error;
        failed = true;
        this.downUntil.set(geocoder.name, this.now() + DOWN_FOR_MS);
        this.logger.warn(
          `Geocoder ${geocoder.name} failed; skipped for a minute: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    if (failed) {
      throw lastFailure;
    }
    return [];
  }
}
