namespace SpectBackend.Processor;

public sealed class WorkerHealthState
{
    private int _isReady;

    public bool IsReady => Volatile.Read(ref _isReady) == 1;

    public void SetReady(bool isReady) => Volatile.Write(ref _isReady, isReady ? 1 : 0);
}
