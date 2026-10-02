using SpectMediaConverter;

var builder = Host.CreateApplicationBuilder(args);
builder.Services.AddSingleton(new ImageConverter(Environment.GetEnvironmentVariable("MEDIA_BASE_DIR") ?? "/dm"));
builder.Services.AddHostedService<ConversionWorker>();
builder.Build().Run();
