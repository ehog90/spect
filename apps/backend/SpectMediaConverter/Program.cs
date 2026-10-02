using SpectMediaConverter;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Console;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://0.0.0.0:8080");
builder.Services.Configure<SimpleConsoleFormatterOptions>(options => options.SingleLine = true);
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
builder.Services.AddSingleton(new ImageConverter(Environment.GetEnvironmentVariable("MEDIA_BASE_DIR") ?? "/dm"));
builder.Services.AddSingleton<WorkerHealthState>();
builder.Services.AddHostedService<ConversionWorker>();

var app = builder.Build();
app.MapMethods("/health/live", ["GET", "HEAD"], () => Results.Ok());
app.MapMethods("/health/ready", ["GET", "HEAD"], (WorkerHealthState health) =>
	health.IsReady ? Results.Ok() : Results.StatusCode(StatusCodes.Status503ServiceUnavailable));
await app.RunAsync();
