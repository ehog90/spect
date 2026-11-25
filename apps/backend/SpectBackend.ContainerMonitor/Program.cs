using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;
using SpectBackend.ContainerMonitor;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls(Environment.GetEnvironmentVariable("ASPNETCORE_URLS") ?? "http://0.0.0.0:8080");
builder.Services.Configure<HostOptions>(options => options.ShutdownTimeout = TimeSpan.FromSeconds(15));

builder.Logging.ClearProviders();
builder.Logging.AddSimpleConsole(options =>
{
    options.SingleLine = true;
    options.IncludeScopes = true;
    options.UseUtcTimestamp = true;
    options.TimestampFormat = "yyyy-MM-dd HH:mm:ss ";
});
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);

// Docker socket proxy
var dockerProxyUrl = Environment.GetEnvironmentVariable("DOCKER_PROXY_URL") ?? "http://localhost:2375";
builder.Services.AddHttpClient<DockerProxyClient>(client =>
{
    client.BaseAddress = new Uri(dockerProxyUrl);
    // stats?stream=false blocks until the daemon captures one sample (~1 s per container)
    client.Timeout = TimeSpan.FromSeconds(10);
});

// MongoDB
var mongoHost = Environment.GetEnvironmentVariable("MONGO_HOST") ?? "localhost";
var mongoPort = int.TryParse(Environment.GetEnvironmentVariable("MONGO_PORT"), out var mp) && mp > 0 ? mp : 27017;
builder.Services.AddSingleton<IMongoDatabase>(_ =>
{
    var settings = new MongoClientSettings
    {
        Server = new MongoServerAddress(mongoHost, mongoPort),
        ConnectTimeout = TimeSpan.FromSeconds(15),
        ApplicationName = "spect-container-monitor",
        MaxConnectionPoolSize = 5,
        MinConnectionPoolSize = 0,
    };
    return new MongoClient(settings).GetDatabase("disqus-finder-dotnet");
});
builder.Services.AddSingleton<ContainerMetricsRepository>();

builder.Services.AddSingleton<ContainerMetricsKafkaProducer>();
builder.Services.AddSingleton<WorkerHealthState>();
builder.Services.AddHostedService<DockerMetricsWorker>();

var app = builder.Build();
app.MapMethods("/health/live", ["GET", "HEAD"], () => Results.Ok());
app.MapMethods("/health/ready", ["GET", "HEAD"], (WorkerHealthState health) =>
    health.IsReady ? Results.Ok() : Results.StatusCode(StatusCodes.Status503ServiceUnavailable));

await app.RunAsync();
