import { ServiceUnavailableException } from '@nestjs/common';
import { Connection } from 'mongoose';

import { HealthController } from './health.controller';
import { KafkaProducerService } from './modules/kafka/services/kafka-producer/kafka-producer.service';
import { RedisCacheService } from './modules/redis-cache/services/redis-cache/redis-cache.service';

describe('HealthController', () => {
  let mongoReadyState = 1;
  let redisReady = true;
  let kafkaConnected = true;
  const mongoConnection = {
    get readyState() {
      return mongoReadyState;
    },
  } as Connection;
  const redisCache = {
    isReady: () => redisReady,
  } as unknown as RedisCacheService;
  const kafkaProducer = {
    isConnected: () => kafkaConnected,
  } as unknown as KafkaProducerService;
  let controller: HealthController;

  beforeEach(() => {
    mongoReadyState = 1;
    redisReady = true;
    kafkaConnected = true;
    controller = new HealthController(
      mongoConnection,
      redisCache,
      kafkaProducer,
    );
  });

  it('reports healthy dependencies', () => {
    expect(controller.ready()).toEqual({
      status: 'ok',
      dependencies: { redis: 'up', mongo: 'up', kafka: 'up' },
    });
  });

  it('reports unavailable when MongoDB is disconnected', () => {
    mongoReadyState = 0;

    expect(() => controller.ready()).toThrow(ServiceUnavailableException);
  });

  it('reports unavailable when Redis is not ready', () => {
    redisReady = false;

    expect(() => controller.ready()).toThrow(ServiceUnavailableException);
  });

  it('reports unavailable when the Kafka producer is not connected', () => {
    kafkaConnected = false;

    expect(() => controller.ready()).toThrow(ServiceUnavailableException);
  });

  it('reports live without checking dependencies', () => {
    expect(controller.live()).toEqual({ status: 'ok' });
  });
});
