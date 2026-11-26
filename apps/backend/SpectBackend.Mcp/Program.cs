using SpectBackend.Mcp.Clients;

var builder = WebApplication.CreateBuilder(args);

if (Environment.GetEnvironmentVariable("ASPNETCORE_URLS") is null)
{
    builder.WebHost.UseUrls("http://localhost:5030");
}

var spectApiUrl = Environment.GetEnvironmentVariable("SPECT_API_URL") ?? "http://localhost:5003";
var userWorkerUrl = Environment.GetEnvironmentVariable("USER_WORKER_URL") ?? "http://localhost:6525";

builder.Services.AddHttpClient<SpectApiClient>(client =>
{
    client.BaseAddress = new Uri(spectApiUrl.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(60);
});
builder.Services.AddHttpClient<UserWorkerApiClient>(client =>
{
    client.BaseAddress = new Uri(userWorkerUrl.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(30);
});

builder.Services.AddMcpServer()
    .WithHttpTransport(options => options.Stateless = true)
    .WithToolsFromAssembly();

var app = builder.Build();
app.MapMcp("/mcp");
app.MapGet("/health/ready", () => Results.Ok("ready"));

await app.RunAsync();
