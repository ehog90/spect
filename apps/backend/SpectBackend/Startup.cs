using System;
using System.IO;
using System.Text.Json.Serialization;
using AspNetCore.Proxy;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.OpenApi.Models;
using SpectBackend.ActionFilters;
using SpectBackend.Interfaces;
using SpectBackend.Services;
using SpectBackend.SignalRHubs;

namespace SpectBackend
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
            services.AddProxies();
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
            services.AddSingleton<IDisqusEnricher, DisqusEnricher>();
            services.AddSingleton<IMongoDao, MongoDao>();
            services.AddSingleton<IFirebaseService, FirebaseService>();
            services.AddSingleton<IMediaHandlerService, MediaHandlerService>();
            services.AddSingleton<ICommentManagerService, CommentManagerService>();
            services.AddSingleton<IDataEnricher, DataEnricher>();
            services.AddSingleton<IDisqusClient, DisqusClient>();
            services.AddSingleton<IDisqusWriteService, DisqusWriteService>();
            services.AddSingleton<IRedisCacheClient, RedisCacheClient>();
            services.AddSingleton<IRedisMessageHandler, RedisMessageHandler>();
            services.AddSingleton<IDisqusExtractorService, DisqusExtractorService>();
            services.AddSwaggerGen(c =>
            {
                c.SwaggerDoc("v1", new OpenApiInfo { Title = "Spect API", Version = "v1" });
            });
            services.AddCors(options =>
            {
                options.AddPolicy("AllowSpecificOrigin",
                    builder => builder.WithOrigins("http://localhost:4200")
                        .AllowAnyMethod()
                        .AllowAnyHeader()
                        .AllowCredentials());
            });
            services.AddHttpContextAccessor();
        }

        // This method gets called by the runtime. Use this method to configure the HTTP request pipeline.
        public void Configure(IApplicationBuilder app, IWebHostEnvironment env)
        {
            string commentBrokerEndpoint = Environment.GetEnvironmentVariable("COMMENT_BROKER_URL") ??
                                           "http://localhost:6700";

            app.UseDefaultFiles();
            if (env.IsDevelopment())
            {
                app.UseDeveloperExceptionPage();
            }

            app.UseCors("AllowSpecificOrigin");
            app.UseCors("allowProdSite");
            if (!env.IsDevelopment())
            {
                app.UseStaticFiles(new StaticFileOptions
                {
                    FileProvider = new PhysicalFileProvider("/ui"),
                    RequestPath = ""
                });
                app.UseStaticFiles(new StaticFileOptions
                {
                    FileProvider = new PhysicalFileProvider(
                        Path.Combine(Directory.GetCurrentDirectory(), "/dm")),
                    RequestPath = "/media"
                });
            }

            app.UseSwagger(options => options.RouteTemplate = "api/sw/{documentName}/sw.json");
            app.UseMvc();
            app.UseSwaggerUI(c =>
            {
                c.SwaggerEndpoint("/api/sw/v1/sw.json", "Spect API");
                c.RoutePrefix = "docs/sw";
            });
            app.UseRouting();
            app.UseEndpoints(endpoints =>
            {
                endpoints.MapHub<CommentEventsHub>("/api/hubs/comment-events");
                endpoints.MapHub<TickEventsHub>("/api/hubs/tick-events");
                endpoints.MapHub<VoteEventsHub>("/api/hubs/vote-events");
            });
            app.UseProxies(proxies =>
            {
                proxies.Map("microservice/comment-broker-backfill",
                    proxy => proxy.UseHttp((context, args) =>
                        $"{commentBrokerEndpoint}/backfill/backfill{context.Request.QueryString}"));
            });
        }
    }
}