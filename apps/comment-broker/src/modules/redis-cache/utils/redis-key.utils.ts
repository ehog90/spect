import { RedisKey } from '../entities/redis-keys';

export function getRedisKey(key: RedisKey, value: string) {
  return `${key}${value}`;
}

export function extractRedisKey(key: RedisKey, storedKey: string) {
  return storedKey.substr(key.length);
}

export function getAllRedisKeys(key: RedisKey) {
  return `${key}*`;
}

export function searchRedisKeys(key: RedisKey, search: string) {
  return `${key}${search}*`;
}
