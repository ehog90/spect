import { brokersFromEnv } from './brokers';

describe('brokersFromEnv', () => {
  it('reads KAFKA_BROKERS, trimming and dropping empty entries', () => {
    expect(brokersFromEnv({ KAFKA_BROKERS: ' a:9092, ,b:9092 ' })).toEqual([
      'a:9092',
      'b:9092',
    ]);
  });

  it('falls back to KAFKA_BOOTSTRAP_SERVERS, then to the host port', () => {
    expect(brokersFromEnv({ KAFKA_BOOTSTRAP_SERVERS: 'c:9092' })).toEqual([
      'c:9092',
    ]);
    expect(brokersFromEnv({ KAFKA_BROKERS: ' , ' })).toEqual([
      'localhost:9094',
    ]);
    expect(brokersFromEnv({})).toEqual(['localhost:9094']);
  });
});
