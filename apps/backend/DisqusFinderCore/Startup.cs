using System.IO;
using System.Text.Json.Serialization;
using DisqusFinderCore.ActionFilters;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Services;
using DisqusFinderCore.SignalRHubs;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.OpenApi.Models;

namespace DisqusFinderCore
{
    public class Startup
    {
        public Startup(IConfiguration configuration)
        {
            Configuration = configuration;
        }

        private IConfiguration Configuration { get; }

        // This method gets called by the runtime. Use this method to add services to the container.
        public void ConfigureServices(IServiceCollection services)
        {
            services.AddMvc(options =>
                {
                    options.Filters.Add(typeof(ValidateModelStateAttribute));
                    options.EnableEndpointRouting = false;
                })
                .AddJsonOptions(options =>
                {
                    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
                });
            services.AddSignalR().AddJsonProtocol(options =>
            {
                options.PayloadSerializerOptions.Converters
                    .Add(new JsonStringEnumConverter());
            });
            services.AddSingleton<IDisqusSchedulerService, DisqusSchedulerService>();
            services.AddSingleton<IDisqusEnricher, DisqusEnricher>();
            services.AddSingleton<IMongoDao, MongoDao>();
            services.AddSingleton<IFirebaseService, FirebaseService>();
            services.AddSingleton<IUserService, UserService>();
            services.AddSingleton<IMediaHandlerService, MediaHandlerService>();
            services.AddSingleton<ILatestCommentCacheService, LatestCommentCacheService>();
            services.AddSingleton<ICommentManagerService, CommentManagerService>();
            services.AddSingleton<IDataEnricher, DataEnricher>();
            services.AddSingleton<ILoggingService, LoggingService>();
            services.AddSingleton<IConfigService, ConfigService>();
            services.AddSingleton<IUserStatusService, UserStatusService>();
            services.AddSingleton<IServiceTest, ServiceTest>();
            services.AddSingleton<ILiveStreamService, LiveStreamService>();
            services.AddSingleton<IDisqusClient, DisqusClient>();
            services.AddSingleton<IDisqusWriteService, DisqusWriteService>();
            services.AddSingleton<IPreferenceService, PreferenceService>();
            services.AddSingleton<IRedisCacheClient, RedisCacheClient>();
            services.AddHostedService<LifeIndexHostedService>();
            services.AddHostedService<BackfillCommentsHostedService>();
            services.AddSwaggerGen(c =>
            {
                c.SwaggerDoc("v1", new OpenApiInfo {Title = "Disqus Finder API", Version = "v1"});
            });
            services.AddCors(options =>
            {
                options.AddPolicy("AllowSpecificOrigin",
                    builder => builder.WithOrigins("http://localhost:4200")
                        .AllowAnyMethod()
                        .AllowAnyHeader()
                        .AllowCredentials());
                options.AddPolicy("allowProdSite",
                    builder => builder.WithOrigins("https://regospy.ehog.hu")
                        .AllowAnyMethod()
                        .AllowAnyHeader()
                        .AllowCredentials());
            });
            services.AddHttpContextAccessor();
        }

        // This method gets called by the runtime. Use this method to configure the HTTP request pipeline.
        public void Configure(IApplicationBuilder app, IWebHostEnvironment env)
        {
            if (env.IsDevelopment())
            {
                app.UseDeveloperExceptionPage();
            }

            app.UseCors("AllowSpecificOrigin");
            app.UseCors("allowProdSite");
            app.UseDefaultFiles();
            app.UseStaticFiles();
            app.UseStaticFiles(new StaticFileOptions
            {
                FileProvider = new PhysicalFileProvider(
                    Path.Combine(Directory.GetCurrentDirectory(), "downloaded-media")),
                RequestPath = "/media"
            });
            app.UseSwagger(
                options => options.RouteTemplate = "api/sw/{documentName}/sw.json");
            app.UseMvc();
            app.UseSwaggerUI(c =>
            {
                c.SwaggerEndpoint("/api/sw/v1/sw.json", "Disqus finder API v1");
                c.RoutePrefix = "docs/sw";
            });
            app.UseRouting();
            app.UseEndpoints(endpoints =>
            {
                endpoints.MapHub<CommentEventsHub>("/api/hubs/comment-events");
                endpoints.MapHub<TickEventsHub>("/api/hubs/tick-events");
                endpoints.MapHub<VoteEventsHub>("/api/hubs/vote-events");
            });
        }
    }
}