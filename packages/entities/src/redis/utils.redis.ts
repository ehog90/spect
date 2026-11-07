import { RedisKey } from './keys.redis.js';

export function getRedisKey(key: RedisKey, value: string): string {
  return `${key}${value}`;
}

export function extractRedisKey(key: RedisKey, storedKey: string): string {
  return storedKey.substr(key.length);
}

export function getAllRedisKeys(key: RedisKey): string {
  return `${key}*`;
}

export function searchRedisKeys(key: RedisKey, search = ''): string {
  return `${key}${search}*`;
}
