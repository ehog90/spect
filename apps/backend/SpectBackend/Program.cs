using System;
using System.IO;
using FirebaseAdmin;
using Google.Apis.Auth.OAuth2;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SpectBackend.Interfaces;

namespace SpectBackend
{
    public class Program
    {
        public static void Main(string[] args)
        {
            var credsDirEnv = Environment.GetEnvironmentVariable("CREDENTIALS_DIR");
            var credsDir = credsDirEnv ?? AppDomain.CurrentDomain.BaseDirectory;
            FirebaseApp.Create(new AppOptions()
            {
                Credential = GoogleCredential.FromFile(Path.Combine(credsDir, "firebase-creds.json")),
            });
            var host = CreateHostBuilder(args).Build();
            var services = host.Services;
            services.GetRequiredService<IMediaHandlerService>();
            services.GetRequiredService<ICommentManagerService>();
            services.GetRequiredService<IRedisService>();
            host.Run();
        }

        public static IHostBuilder CreateHostBuilder(string[] args) =>
            Host.CreateDefaultBuilder(args)
                .ConfigureServices((_, services) =>
                    services.Configure<HostOptions>(options => options.ShutdownTimeout = TimeSpan.FromSeconds(30)))
                .ConfigureLogging(logging =>
                {
                    logging.ClearProviders();
                    logging.AddConsole();
                })
                .ConfigureWebHostDefaults(webBuilder => { webBuilder.UseStartup<Startup>(); });
    }
}