const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
// Sun centre 0.833° below the horizon: solar disc radius plus atmospheric refraction.
const SUNRISE_ALTITUDE = -0.833 * RAD;

export interface ISunTimes {
   sunrise: Date;
   sunset: Date;
}

const fromJulian = (j: number): Date => new Date((j + 0.5 - J1970) * DAY_MS);

/**
 * Sunrise and sunset for the calendar day of `day` at the given location.
 * Pass a time near local noon. Not valid inside the polar circles.
 */
export function sunTimes(day: Date, lat: number, lon: number): ISunTimes {
   const lw = -lon * RAD;
   const phi = lat * RAD;
   const d = day.valueOf() / DAY_MS - 0.5 + J1970 - J2000;
   const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
   const solarDay = 0.0009 + lw / (2 * Math.PI) + n;

   const meanAnomaly = RAD * (357.5291 + 0.98560028 * solarDay);
   const center =
      RAD *
      (1.9148 * Math.sin(meanAnomaly) +
         0.02 * Math.sin(2 * meanAnomaly) +
         0.0003 * Math.sin(3 * meanAnomaly));
   const eclipticLongitude = meanAnomaly + center + RAD * 102.9372 + Math.PI;
   const declination = Math.asin(Math.sin(RAD * 23.4397) * Math.sin(eclipticLongitude));

   const transit =
      J2000 + solarDay + 0.0053 * Math.sin(meanAnomaly) - 0.0069 * Math.sin(2 * eclipticLongitude);
   const hourAngle = Math.acos(
      (Math.sin(SUNRISE_ALTITUDE) - Math.sin(phi) * Math.sin(declination)) /
         (Math.cos(phi) * Math.cos(declination)),
   );
   const setCycle = 0.0009 + (hourAngle + lw) / (2 * Math.PI) + n;
   const set = J2000 + setCycle + 0.0053 * Math.sin(meanAnomaly) - 0.0069 * Math.sin(2 * eclipticLongitude);
   const rise = transit - (set - transit);

   return { sunrise: fromJulian(rise), sunset: fromJulian(set) };
}
