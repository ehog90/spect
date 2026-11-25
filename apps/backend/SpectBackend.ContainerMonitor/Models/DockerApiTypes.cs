namespace SpectBackend.ContainerMonitor.Models;

public record ContainerInfo
{
    public string Id { get; init; } = "";
    public List<string> Names { get; init; } = [];
    public string Image { get; init; } = "";
    public string State { get; init; } = "";
    public Dictionary<string, string> Labels { get; init; } = new();
}

public record ContainerStats
{
    public CpuStats CpuStats { get; init; } = new();
    public CpuStats PrecpuStats { get; init; } = new();
    public MemoryStats MemoryStats { get; init; } = new();
    public Dictionary<string, NetworkStats>? Networks { get; init; }
    public BlkioStats? BlkioStats { get; init; }
}

public record CpuStats
{
    public CpuUsage CpuUsage { get; init; } = new();
    public long SystemCpuUsage { get; init; }
    public int OnlineCpus { get; init; }
}

public record CpuUsage
{
    public long TotalUsage { get; init; }
}

public record MemoryStats
{
    public long Usage { get; init; }
    public long Limit { get; init; }
    // Keyed by stat name; present for both cgroup v1 ("cache") and cgroup v2 ("inactive_file")
    public Dictionary<string, long>? Stats { get; init; }
}

public record NetworkStats
{
    public long RxBytes { get; init; }
    public long TxBytes { get; init; }
}

public record BlkioStats
{
    public List<BlkioEntry>? IoServiceBytesRecursive { get; init; }
}

public record BlkioEntry
{
    public string Op { get; init; } = "";
    public long Value { get; init; }
}
