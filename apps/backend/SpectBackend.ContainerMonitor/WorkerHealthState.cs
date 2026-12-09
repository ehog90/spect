namespace SpectBackend.ContainerMonitor;

public class WorkerHealthState
{
    private volatile bool _ready;

    public bool IsReady => _ready;

    public void SetReady() => _ready = true;
}
