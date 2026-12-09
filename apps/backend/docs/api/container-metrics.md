# Container Metrics — Kafka Consumer Guide

`spect-container-monitor` collects resource metrics from every running Docker container and
publishes one message per container per collection cycle to the `container-metrics` Kafka topic.

## Topic

| Property | Value |
|---|---|
| **Topic name** | `spect-container-metrics` (overridable via `KAFKA_METRICS_TOPIC`) |
| **Collection interval** | 30 s by default (`COLLECTION_INTERVAL_SECONDS`) |
| **Scope** | Containers matching `com.docker.compose.project=COMPOSE_PROJECT`; all host containers when `COMPOSE_PROJECT` is unset |
| **Message key** | `{serviceName}/{replicaIndex}` — e.g. `spect-api/2` |
| **Value format** | UTF-8 JSON |

## Message key

The key is `{serviceName}/{replicaIndex}`.

- **`serviceName`** — value of the `com.docker.compose.service` label; falls back to the container
  name for containers not started by Compose.
- **`replicaIndex`** — `com.docker.compose.container-number` parsed to a 1-based integer; `1` when the label is absent.

Because Kafka routes messages with the same key to the same partition, all metrics for a given
service replica arrive in order on one partition. Consumers that join at an offset see a consistent
time series per replica without cross-partition merging.

## JSON payload

All field names are **camelCase**.

```jsonc
{
  "id": "6837f2a1c4e0a1b2c3d4e5f6",   // MongoDB ObjectId (string)
  "containerId": "a3f9b1c2d4e5",        // first 12 chars of the Docker container ID
  "containerName": "spect-api-1",        // container name without the leading "/"
  "serviceName": "spect-api",            // com.docker.compose.service label
  "replicaIndex": 2,                     // com.docker.compose.container-number parsed to int (1-based)
  "collectedAt": "2026-11-25T14:00:00Z", // UTC ISO-8601 timestamp of this sample
  "collectorHost": "monitor-host-1",     // hostname of the spect-container-monitor instance

  // CPU
  "cpuUsagePercent": 12.34,  // % of total host CPU used by this container across all cores

  // Memory (working set = usage minus page cache)
  "memoryUsageBytes": 134217728,   // working-set bytes
  "memoryLimitBytes": 1073741824,  // container memory limit (0 = unlimited / host total)
  "memoryUsagePercent": 12.5,      // memoryUsageBytes / memoryLimitBytes × 100

  // Network (cumulative counters since container start, summed across all interfaces)
  "networkRxBytes": 10485760,
  "networkTxBytes": 5242880,

  // Block I/O (cumulative counters since container start)
  "blockReadBytes": 20971520,
  "blockWriteBytes": 4194304
}
```

### Notes

- **`cpuUsagePercent`** is calculated as
  `(cpuDelta / systemDelta) × onlineCpus × 100`, matching the formula `docker stats` uses.
  Values above 100 are possible on multi-core hosts when a container uses more than one core.
- **`memoryUsageBytes`** subtracts the page cache (`inactive_file` on cgroup v2, `cache` on
  cgroup v1) from the raw usage counter, so it reflects the container's actual working set.
- **`networkRxBytes` / `networkTxBytes`** and the block I/O counters are **cumulative** since
  container start. To get a rate, subtract consecutive samples:
  `rate = (current - previous) / intervalSeconds`.
- **`memoryLimitBytes`** is `0` when no memory limit is set (Compose `mem_limit` or
  `deploy.resources.limits.memory` absent). In this case `memoryUsagePercent` is also `0`.

## Partitioning and deduplication

Each service replica maps to a fixed partition via its key (`serviceName/replicaIndex`). A consumer
processing partition *P* sees only the replicas whose key hashes to *P*; it never needs to
correlate messages across partitions for a single replica's time series.

The monitor runs as a **single instance** (no Compose replicas), so duplicate messages for the same
`(containerId, collectedAt)` do not occur under normal operation.

## Replica identification

Services that run with multiple Compose replicas produce separate messages per replica:

| Key | `serviceName` | `replicaIndex` | `containerName` |
|---|---|---|---|
| `spect-api/1` | `spect-api` | `1` | `spect-api-1` |
| `spect-api/2` | `spect-api` | `2` | `spect-api-2` |

Group by `(serviceName, replicaIndex)` to track one replica's resource consumption over time.
Group by `serviceName` and aggregate to get service-level totals.
