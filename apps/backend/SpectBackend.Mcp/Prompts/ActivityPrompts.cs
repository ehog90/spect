using System.ComponentModel;
using ModelContextProtocol.Server;

namespace SpectBackend.Mcp.Prompts;

[McpServerPromptType]
public sealed class ActivityPrompts
{
    [McpServerPrompt(Name = "last_active_users", Title = "Last active users"),
     Description("Summarize the users who commented most recently, with their names, forums and activity.")]
    public static string LastActiveUsers(
        [Description("Only look at this forum (Disqus forum ID). Omit for all forums.")] string? forumId = null,
        [Description("Number of users to report (default 10).")] int count = 10)
    {
        var scope = string.IsNullOrWhiteSpace(forumId) ? "across all watched forums" : $"in the forum '{forumId}'";
        var forumArgument = string.IsNullOrWhiteSpace(forumId) ? string.Empty : $" with forumId '{forumId}'";
        return $"""
            Report the {count} most recently active users {scope}.

            1. Call get_recent_user_activity{forumArgument} with limit {count} to get the user IDs, their last comment time and comment count.
            2. Call get_user_details for each user to resolve the name. If a custom name is set, use it as the user's name; the Disqus display name is not a former name and must not be preferred over the custom name. Mention the user's label when one is set, and flag users that have a Disqus block (DisqusBlocked).
            3. Call get_watched_forums once to show forum names instead of forum IDs.
            4. Present a table ordered by last activity, newest first, with the columns: name, user ID, forum, last comment time, comment count.

            Only report what the tools return; do not guess missing values.
            """;
    }

    [McpServerPrompt(Name = "last_active_threads", Title = "Last active threads"),
     Description("Summarize the threads that received comments most recently, with their forums and activity.")]
    public static string LastActiveThreads(
        [Description("Look back this many hours (1-168, default 24).")] int hours = 24,
        [Description("Number of threads to report (default 10).")] int count = 10,
        [Description("Optional text to match against the thread title or slug.")] string? search = null)
    {
        var searchArgument = string.IsNullOrWhiteSpace(search) ? string.Empty : $" and search '{search}'";
        var searchScope = string.IsNullOrWhiteSpace(search) ? string.Empty : $" matching '{search}'";
        return $"""
            Report the {count} most recently active threads{searchScope} from the last {hours} hours.

            1. Call get_last_threads with hours {hours}, limit {count}{searchArgument}.
            2. Call get_watched_forums once to show forum names instead of forum IDs.
            3. For the two or three most active threads, call get_thread_stats with the same hours to describe how the activity developed (for example a burst of comments or steady discussion).
            4. Present a table ordered by last activity, newest first, with the columns: title, forum, last comment time, total comment count, thread link. Follow it with a short note on the most active threads.

            Only report what the tools return; do not guess missing values.
            """;
    }
}
