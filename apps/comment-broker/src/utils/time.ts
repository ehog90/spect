export type TimeUnit = 'S' | 'MS';

export function days(amount: number, unit: TimeUnit) {
  if (unit === 'MS') {
    return amount * 24 * 60 * 60 * 1000;
  }
  return amount * 24 * 60 * 60;
}

export function hours(amount: number, unit: TimeUnit) {
  if (unit === 'MS') {
    return amount * 60 * 60 * 1000;
  }
  return amount * 60 * 60;
}

export function minutes(amount: number, unit: TimeUnit) {
  if (unit === 'MS') {
    return amount * 60 * 1000;
  }
  return amount * 60;
}

export function seconds(amount: number, unit: TimeUnit) {
  if (unit === 'MS') {
    return amount * 1000;
  }
  return amount;
}
