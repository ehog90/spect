import { Kafka } from 'kafkajs';

const brokers = (process.env.KAFKA_BROKERS ?? 'localhost:9094').split(',');
const hours = parseInt(process.env.HOURS ?? '24', 10);

const kafka = new Kafka({
  clientId: 'check-outdated-users-producer',
  brokers,
});

const producer = kafka.producer();

async function produce() {
  try {
    await producer.connect();
    console.log(`Connected to Kafka brokers: ${brokers.join(',')}`);

    const message = {
      hours,
      requestedAt: new Date().toISOString(),
    };

    await producer.send({
      topic: 'check_outdated_users',
      messages: [
        {
          key: 'check_outdated_users',
          value: JSON.stringify(message),
        },
      ],
    });

    console.log(`✅ Published check-outdated-users command:`);
    console.log(JSON.stringify(message, null, 2));
  } catch (error) {
    console.error('❌ Failed to produce message:', error);
    process.exit(1);
  } finally {
    await producer.disconnect();
  }
}

produce();
