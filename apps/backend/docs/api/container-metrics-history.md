# Container Metrics History — REST Consumer Guide

Reads the samples that `spect-container-monitor` stores in the `container_metrics` collection
(see [container-metrics.md](container-metrics.md) for how they are collected and the field semantics).

Introduced in changelog version **2026-11-26-1**.

## Request

```
GET /api/container-metrics/history?hours=6&serviceName=spect-api&resolutionSeconds=60
```

| Parameter | Default | Description |
|---|---|---|
| `hours` | `1` | History length ending now. 1–168, otherwise `400`. |
| `serviceName` | all | Only this Compose service. |
| `resolutionSeconds` | auto | Bucket size, min `30` (the collection interval), otherwise `400`. Auto picks the smallest multiple of 30 s that keeps every replica at ≤ 500 points (1 h → 30 s, 24 h → 180 s, 168 h → 1230 s). |

## Response

```jsonc
{
  "from": "2026-11-26T08:00:00Z",
  "to": "2026-11-26T14:00:00Z",
  "resolutionSeconds": 60,
  "services": [
    {
      "serviceName": "spect-api",
      "replicas": [
        {
          "replicaIndex": 1,
          "containerName": "spect-api-1",
          "points": [
            {
              "time": "2026-11-26T08:00:00Z",   // bucket start (UTC), oldest first
              "cpuUsagePercent": 12.3,           // average over the bucket
              "memoryUsageBytes": 134217728,     // average over the bucket
              "memoryLimitBytes": 1073741824,    // 0 = unlimited
              "memoryUsagePercent": 12.5,        // average over the bucket
              "networkRxBytes": 10485760,        // cumulative, last sample of the bucket
              "networkTxBytes": 5242880,
              "blockReadBytes": 20971520,
              "blockWriteBytes": 4194304
            }
          ]
        }
      ]
    }
  ]
}
```

Services and replicas are sorted by name / `replicaIndex`. Buckets with no samples (e.g. container
stopped) are omitted, so points are not guaranteed to be evenly spaced.

## Notes

- Network and block I/O values are **cumulative since container start**; a drop between points means
  the container restarted. Rate = `(next - current) / resolutionSeconds`, clamped at 0.
- Performance: filtering, bucketing and grouping run in a single MongoDB aggregation using the
  `collectedAt` / `(serviceName, collectedAt)` indexes; the API only maps the already-reduced result.
  Responses carry `Cache-Control: public, max-age=15`.
- For live updates use the Kafka topic instead; this endpoint is for charts and backfill.
