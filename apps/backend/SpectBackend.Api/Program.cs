using System;
using System.IO;
using System.Reflection;
using System.Text.Json.Serialization;
using System.Threading;
using AspNetCore.Proxy;
using FirebaseAdmin;
using Google.Apis.Auth.OAuth2;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.OpenApi;
using Scalar.AspNetCore;
using SpectBackend.ActionFilters;
using SpectBackend.Endpoints;
using SpectBackend.HostedServices;
using SpectBackend.Interfaces;
using SpectBackend.Services;
using SpectBackend.Utils;
using StackExchange.Redis;
var credsDir = Environment.GetEnvironmentVariable("CREDENTIALS_DIR") ?? AppContext.BaseDirectory;
FirebaseApp.Create(new AppOptions
{
    Credential = (await CredentialFactory.FromFileAsync<ServiceAccountCredential>(Path.Combine(credsDir, "firebase-creds.json"), CancellationToken.None)).ToGoogleCredential()
});

var builder = WebApplication.CreateBuilder(args);
builder.Services.Configure<HostOptions>(options => options.ShutdownTimeout = TimeSpan.FromSeconds(30));
builder.Logging.ClearProviders();
builder.Logging.AddSimpleConsole(options => options.SingleLine = true);

builder.Services.AddHealthChecks();
builder.Services.AddProblemDetails();
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.ExcludedMimeTypes = new[] { "text/event-stream" };
});
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddProxies();
builder.Services.AddEndpointsApiExplorer();
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});
builder.Services.AddControllers(options => options.Filters.Add<ValidateModelStateAttribute>())
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        // Chronology reply trees nest two JSON levels per reply; the default limit of 64 cuts off threads ~30 replies deep.
        options.JsonSerializerOptions.MaxDepth = 512;
    });
builder.Services.AddSingleton<IDisqusEnricher, DisqusEnricher>();
builder.Services.AddSingleton<IConnectionMultiplexer>(_ =>
    ConnectionMultiplexer.Connect(Environment.GetEnvironmentVariable("REDIS_HOST") ?? "localhost"));
builder.Services.AddSingleton<IMongoDao, MongoDao>();
builder.Services.AddSingleton<IWatchedForumsNotifier, WatchedForumsNotifier>();
builder.Services.AddHttpClient<IUserWorkerClient, UserWorkerClient>(client =>
{
    client.BaseAddress = new Uri(
        (Environment.GetEnvironmentVariable("USER_WORKER_URL") ?? "http://localhost:6525").TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(15);
});
builder.Services.AddSingleton<ISavedSearchService, SavedSearchService>();
builder.Services.AddSingleton<IMediaCache, MediaCache>();
builder.Services.AddHostedService<MediaCacheWarmer>();
builder.Services.AddSingleton<IFirebaseService, FirebaseService>();
builder.Services.AddSingleton<IMediaHandlerService, MediaHandlerService>();
builder.Services.AddSingleton<IDataEnricher, DataEnricher>();
builder.Services.AddSingleton<IDisqusClient, DisqusClient>();
builder.Services.AddSingleton<IDisqusWriteService, DisqusWriteService>();
builder.Services.AddSingleton<IKafkaMessagingService, KafkaMessagingService>();
builder.Services.AddSingleton<IDisqusExtractorService, DisqusExtractorService>();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo { Title = "Spect API", Version = "v1" });
    var xmlFile = $"{Assembly.GetExecutingAssembly().GetName().Name}.xml";
    var xmlPath = Path.Combine(AppContext.BaseDirectory, xmlFile);
    options.IncludeXmlComments(xmlPath);
});
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowSpecificOrigin", policy => policy.WithOrigins("http://localhost:4200")
        .AllowAnyMethod()
        .AllowAnyHeader()
        .AllowCredentials());
});
builder.Services.AddHttpContextAccessor();

var app = builder.Build();
app.Services.GetRequiredService<IMediaHandlerService>();
WordCloudBuilder.Preload();

app.UseResponseCompression();
app.UseDefaultFiles();
app.MapHealthChecks("/health");
if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
}
else
{
    app.UseExceptionHandler();
    app.UseStatusCodePages();
}

app.UseRouting();
app.UseCors("AllowSpecificOrigin");
app.UseCors("allowProdSite");
app.UseSwagger(options => options.RouteTemplate = "api/sw/{documentName}/sw.json");
new MediaEndpoints().Map(app);
app.MapControllers();
app.MapScalarApiReference("/docs", options =>
{
    options.WithTitle("Spect API")
           .WithOpenApiRoutePattern("/api/sw/v1/sw.json");
});

app.Run();
