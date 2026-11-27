using System;
using System.Collections.Generic;

namespace SpectBackend.Entities.Intermediate
{
    /// <summary>The word cloud at offset 0 plus the per-day diffs for sliding the window back in time.</summary>
    /// <param name="WindowEnd">Exclusive UTC end of the offset-0 window (start of tomorrow).</param>
    /// <param name="Days">Window length in days.</param>
    /// <param name="Words">Word counts of the offset-0 window.</param>
    /// <param name="Steps">Step <c>i</c> turns the window at offset <c>i-1</c> into the one at offset <c>i</c>.</param>
    public sealed record SlidingWordCloud(DateTime WindowEnd, int Days, Dictionary<string, int> Words,
        List<SlidingWordCloudStep> Steps);

    /// <param name="OffsetDays">The offset (days back from today) the window has after this step.</param>
    /// <param name="Delta">Signed per-word change; words that did not change are omitted.</param>
    public sealed record SlidingWordCloudStep(int OffsetDays, Dictionary<string, int> Delta);
}
