using FirebaseAdmin;
using Google.Apis.Auth.OAuth2;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using SpectBackend.Interfaces;
using SpectBackend.Processor;
using SpectBackend.Services;
using StackExchange.Redis;

var credsDir = Environment.GetEnvironmentVariable("CREDENTIALS_DIR") ?? AppContext.BaseDirectory;
FirebaseApp.Create(new AppOptions
{
    Credential = (await CredentialFactory.FromFileAsync<ServiceAccountCredential>(Path.Combine(credsDir, "firebase-creds.json"), CancellationToken.None)).ToGoogleCredential()
});

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls(Environment.GetEnvironmentVariable("ASPNETCORE_URLS") ?? "http://0.0.0.0:8080");
builder.Services.Configure<HostOptions>(options => options.ShutdownTimeout = TimeSpan.FromSeconds(30));
builder.Logging.ClearProviders();
builder.Logging.AddSimpleConsole(options => options.SingleLine = true);
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);

builder.Services.AddOptions<KafkaOptions>()
    .Configure(options =>
    {
        options.BootstrapServers = Environment.GetEnvironmentVariable("KAFKA_BOOTSTRAP_SERVERS") ?? options.BootstrapServers;
        options.GroupId = Environment.GetEnvironmentVariable("KAFKA_CONSUMER_GROUP_ID") ?? options.GroupId;
        if (int.TryParse(Environment.GetEnvironmentVariable("KAFKA_MAX_POLL_INTERVAL_MS"), out var pollInterval))
        {
            options.MaxPollIntervalMs = pollInterval;
        }
    });

builder.Services.AddSingleton<IConnectionMultiplexer>(_ =>
    ConnectionMultiplexer.Connect(Environment.GetEnvironmentVariable("REDIS_HOST") ?? "localhost"));
builder.Services.AddSingleton<IDisqusEnricher, DisqusEnricher>();
builder.Services.AddSingleton<IMongoDao, MongoDao>();
builder.Services.AddSingleton<IMediaCache, MediaCache>();
builder.Services.AddSingleton<IFirebaseService, FirebaseService>();
builder.Services.AddSingleton<IMediaHandlerService, MediaHandlerService>();
builder.Services.AddSingleton<IDisqusClient, DisqusClient>();
builder.Services.AddSingleton<IKafkaMessagingService, KafkaMessagingService>();
builder.Services.AddSingleton<IRedisCacheClient, RedisCacheClient>();

builder.Services.AddSingleton<WorkerHealthState>();
builder.Services.AddSingleton<ReferenceDataCache>();
builder.Services.AddSingleton<CommentProcessor>();
builder.Services.AddHostedService<ReferenceDataRefresher>();
builder.Services.AddHostedService<KafkaConsumerWorker>();

var app = builder.Build();
app.MapMethods("/health/live", ["GET", "HEAD"], () => Results.Ok());
app.MapMethods("/health/ready", ["GET", "HEAD"], (WorkerHealthState health) =>
    health.IsReady ? Results.Ok() : Results.StatusCode(StatusCodes.Status503ServiceUnavailable));
await app.RunAsync();

