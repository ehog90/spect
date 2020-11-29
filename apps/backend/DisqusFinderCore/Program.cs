using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DisqusFinderCore
{
    public class Program
    {
        public static void Main(string[] args)
        {
            var host = CreateHostBuilder(args).Build();

            var services = host.Services;

            services.GetRequiredService<ILiveStreamService>();
            services.GetRequiredService<IDisqusSchedulerService>();
            services.GetRequiredService<IUserService>();
            services.GetRequiredService<IMediaHandlerService>();
            services.GetRequiredService<ILatestCommentCacheService>();
            services.GetRequiredService<ICommentManagerService>();
            services.GetRequiredService<ILoggingService>();
            services.GetRequiredService<ILifeIndexService>();

            host.Run();
        }

        public static IHostBuilder CreateHostBuilder(string[] args) =>
            Host.CreateDefaultBuilder(args)
                .ConfigureLogging(logging =>
                {
                    logging.ClearProviders();
                    logging.AddConsole();
                })
                .ConfigureWebHostDefaults(webBuilder => { webBuilder.UseStartup<Startup>(); });
    }
}