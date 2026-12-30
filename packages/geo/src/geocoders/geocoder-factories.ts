import type { Geocoder } from './geocoder';
import { NominatimGeocoder } from './nominatim.geocoder';
import { PhotonGeocoder } from './photon.geocoder';

/** The geocoders by the name GEOCODERS selects them with. */
export const GEOCODER_FACTORIES: Record<string, () => Geocoder> = {
  [PhotonGeocoder.geocoderName]: () => new PhotonGeocoder(),
  [NominatimGeocoder.geocoderName]: () => new NominatimGeocoder(),
};

/**
 * GEOCODERS: the comma-separated list of geocoders in the order they are tried, nominatim by default (set
 * photon,nominatim to try Photon first). Throws for an empty list or an unknown name, so the server does not start.
 */
export const parseGeocoderNames = (value: string | undefined): string[] => {
  const names = [
    ...new Set(
      (value ?? 'nominatim')
        .split(',')
        .map((name) => name.trim())
        .filter((name) => name.length > 0)
        .map((name) => name.toLowerCase()),
    ),
  ];
  const available = `${PhotonGeocoder.geocoderName}, ${NominatimGeocoder.geocoderName}`;
  if (names.length === 0) {
    throw new Error('GEOCODERS is empty. Available: photon, nominatim.');
  }
  for (const name of names) {
    if (!(name in GEOCODER_FACTORIES)) {
      throw new Error(
        `Unknown geocoder '${name}' in GEOCODERS. Available: ${available}.`,
      );
    }
  }
  return names;
};
