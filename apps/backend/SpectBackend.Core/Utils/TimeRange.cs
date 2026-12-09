using System;
using System.Globalization;

namespace SpectBackend.Utils;

/// <summary>Time windows of the range queries: lastHours or from/to, at most 31 days. Shared by the API, the MCP server and the chat.</summary>
public static class TimeRange
{
    // Same 31-day cap as the range endpoints of SpectBackend.Api.
    public static readonly TimeSpan MaxWindow = TimeSpan.FromDays(31);

    public static (DateTimeOffset From, DateTimeOffset To) Resolve(double? lastHours, string? from, string? to)
    {
        var now = DateTimeOffset.UtcNow;
        if (from is null && to is null)
        {
            var hours = lastHours ?? 24;
            if (hours <= 0 || TimeSpan.FromHours(hours) > MaxWindow)
            {
                throw new ArgumentException($"lastHours must be greater than 0 and at most {MaxWindow.TotalHours}.");
            }

            return (now.AddHours(-hours), now);
        }

        if (lastHours is not null)
        {
            throw new ArgumentException("Use either lastHours or from/to, not both.");
        }

        if (from is null)
        {
            throw new ArgumentException("from is required when to is given.");
        }

        var start = Parse(from, nameof(from));
        var end = to is null ? now : Parse(to, nameof(to));
        if (start >= end)
        {
            throw new ArgumentException("from must be earlier than to.");
        }

        if (end - start > MaxWindow)
        {
            throw new ArgumentException($"The window must not exceed {MaxWindow.TotalDays} days.");
        }

        return (start, end);
    }

    // Values without an offset are read as UTC.
    private static DateTimeOffset Parse(string value, string name) =>
        DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var result)
            ? result
            : throw new ArgumentException($"{name} must be an ISO 8601 date-time, for example 2026-11-26T10:00:00Z.");
}
