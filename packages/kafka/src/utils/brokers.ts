const DEFAULT_BROKERS = ['localhost:9094'];

/**
 * The brokers from KAFKA_BROKERS (the Node services) or KAFKA_BOOTSTRAP_SERVERS (the name the .NET services and the
 * MCP server use), comma separated. Falls back to the Redpanda port exposed on the host.
 */
export function brokersFromEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  const configured = (env.KAFKA_BROKERS || env.KAFKA_BOOTSTRAP_SERVERS)
    ?.split(',')
    .map((broker) => broker.trim())
    .filter(Boolean);
  return configured?.length ? configured : DEFAULT_BROKERS;
}
