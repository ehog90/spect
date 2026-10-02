using SpectMediaConverter;
using Microsoft.Extensions.Logging.Console;
using Microsoft.Extensions.Options;

var builder = Host.CreateApplicationBuilder(args);
builder.Services.Configure<SimpleConsoleFormatterOptions>(options => options.SingleLine = true);
builder.Services.AddSingleton(new ImageConverter(Environment.GetEnvironmentVariable("MEDIA_BASE_DIR") ?? "/dm"));
builder.Services.AddHostedService<ConversionWorker>();
builder.Build().Run();
