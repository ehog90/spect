using System.Text.Json;
using Confluent.Kafka;

namespace SpectMediaConverter;

public sealed class ConversionWorker : BackgroundService
{
    private const string RequestTopic = "media_convert_requests";
    private const string ResultTopic = "media_converted";
    private const string TicksTopic = "ticks";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly ImageConverter _converter;
    private readonly WorkerHealthState _health;
    private readonly ILogger<ConversionWorker> _logger;
    private readonly HttpClient _http = new()
        { MaxResponseContentBufferSize = 20_971_520, Timeout = TimeSpan.FromSeconds(30) };

    private readonly IConsumer<Ignore, string> _consumer;
    private readonly IProducer<Null, string> _producer;

    public ConversionWorker(ImageConverter converter, WorkerHealthState health, ILogger<ConversionWorker> logger)
    {
        _converter = converter;
        _health = health;
        _logger = logger;
        var servers = Environment.GetEnvironmentVariable("KAFKA_BOOTSTRAP_SERVERS") ?? "localhost:9094";
        _producer = new ProducerBuilder<Null, string>(new ProducerConfig { BootstrapServers = servers }).Build();
        _consumer = new ConsumerBuilder<Ignore, string>(new ConsumerConfig
        {
            BootstrapServers = servers,
            GroupId = Environment.GetEnvironmentVariable("KAFKA_CONSUMER_GROUP_ID") ?? "spect-media-converter",
            AutoOffsetReset = AutoOffsetReset.Earliest,
            EnableAutoCommit = false,
            // Conversions can take a long time between polls; avoid the broker
            // evicting this member ("Unknown member") while HandleAsync runs.
            MaxPollIntervalMs = int.TryParse(Environment.GetEnvironmentVariable("KAFKA_MAX_POLL_INTERVAL_MS"), out var pollInterval)
                ? pollInterval
                : 30 * 60 * 1000,
            SessionTimeoutMs = 45_000
        }).Build();
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken) =>
        Task.Run(() => RunAsync(stoppingToken), stoppingToken);

    private async Task RunAsync(CancellationToken ct)
    {
        _consumer.Subscribe(RequestTopic);
        _health.SetReady(true);
        _logger.LogInformation("📡 Listening on {Topic}", RequestTopic);
        try
        {
            while (!ct.IsCancellationRequested)
            {
                ConsumeResult<Ignore, string> result;
                try
                {
                    result = _consumer.Consume(ct);
                }
                catch (ConsumeException exception)
                {
                    _logger.LogError(exception, "🚨 Kafka consume failed");
                    continue;
                }

                await HandleAsync(result.Message.Value, ct);
                TryCommit(result);
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
        }
        finally
        {
            _health.SetReady(false);
            try
            {
                _consumer.Close();
            }
            finally
            {
                var pending = _producer.Flush(TimeSpan.FromSeconds(10));
                if (pending == 0)
                {
                    _logger.LogInformation("✅ Kafka producer flushed");
                }
                else
                {
                    _logger.LogWarning("⚠️ Kafka producer shutdown with {Pending} message(s) pending", pending);
                }
            }
        }
    }

    private void TryCommit(ConsumeResult<Ignore, string> result)
    {
        try
        {
            _consumer.Commit(result);
        }
        catch (KafkaException exception) when (exception.Error.Code
            is ErrorCode.UnknownMemberId
            or ErrorCode.IllegalGeneration
            or ErrorCode.RebalanceInProgress
            or ErrorCode.GroupCoordinatorNotAvailable
            or ErrorCode.NotCoordinatorForGroup)
        {
            // A rebalance removed us from the group (or the coordinator moved).
            // The uncommitted message will be re-consumed after rejoining; conversion is idempotent.
            _logger.LogWarning(exception,
                "⚠️ Kafka commit skipped ({Code}) — consumer group rebalanced; message may be reprocessed",
                exception.Error.Code);
        }
        catch (KafkaException exception)
        {
            _logger.LogError(exception, "🚨 Kafka commit failed ({Code})", exception.Error.Code);
        }
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        _health.SetReady(false);
        _logger.LogInformation("🛑 Graceful shutdown requested");
        await base.StopAsync(cancellationToken);
    }

    private async Task HandleAsync(string message, CancellationToken ct)
    {
        try
        {
            var request = JsonSerializer.Deserialize<MediaConversionRequest>(message, Json);
            if (request?.MediaUrls is not { Count: > 0 })
            {
                return;
            }

            var converted = new List<ConvertedMedia>();
            foreach (var url in request.MediaUrls)
            {
                try
                {
                    _logger.LogInformation("🔄 Converting {Url}", url);
                    using var response = await _http.GetAsync(url, ct);
                    response.EnsureSuccessStatusCode();
                    var bytes = await response.Content.ReadAsByteArrayAsync(ct);
                    converted.Add(_converter.Convert(url, bytes));
                    _logger.LogInformation("✅ Converted {Url}", url);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogError(exception, "🖼️ Failed to convert {Url}", url);
                }
            }

            if (converted.Count > 0)
            {
                var json = JsonSerializer.Serialize(new MediaConversionResult(request.Comment, converted), Json);
                await _producer.ProduceAsync(ResultTopic, new Message<Null, string> { Value = json }, ct);
                _logger.LogInformation("📤 Published {Count} converted media item(s) to {Topic}", converted.Count, ResultTopic);

                foreach (var media in converted)
                {
                    var tick = JsonSerializer.Serialize(new MediaTick(MediaTick.MediaEventType, media.Path, media.SourceUrl), Json);
                    await _producer.ProduceAsync(TicksTopic, new Message<Null, string> { Value = tick }, ct);
                }

                _logger.LogInformation("📤 Published {Count} media tick(s) to {Topic}", converted.Count, TicksTopic);
            }
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            _logger.LogError(exception, "⚠️ Media conversion request failed");
        }
    }

    public override void Dispose()
    {
        _consumer.Dispose();
        _producer.Dispose();
        _http.Dispose();
        base.Dispose();
    }
}
