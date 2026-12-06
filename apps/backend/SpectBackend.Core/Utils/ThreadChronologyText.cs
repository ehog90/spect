using System;
using System.Collections.Generic;
using System.Text;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Utils
{
    /// <summary>The plain-text export of a thread: a header and one line per comment, replies indented by two spaces per level.</summary>
    public sealed record ThreadChronologyExport(string Text, string FileName);

    /// <summary>
    /// Builds the compact, AI-friendly text of a thread. Shared by the <c>chronology/{threadId}/txt</c> download and the
    /// MCP tools, so both give the same text.
    /// </summary>
    public static class ThreadChronologyText
    {
        public static ThreadChronologyExport Build(SavedThread thread, string threadId, List<Comment> comments,
            DateTime now)
        {
            var chronology = CommentChronology.InitTree(comments);
            var title = thread.CleanTitle ?? thread.Title ?? threadId;
            var forum = thread.ForumId ?? "unknown";

            var sb = new StringBuilder();
            sb.AppendLine($"# AI CONTEXT: Threaded comment discussion export. Thread: \"{title}\" | Forum: {forum} | Exported: {now:yyyy-MM-dd HH:mm:ss} UTC. Each line starts with [timestamp] author: message. Two spaces of indentation per reply level; indented comments are replies to the nearest less-indented comment above them.");
            sb.AppendLine($"Thread: {title}");
            sb.AppendLine($"Forum: {forum}");
            sb.AppendLine($"URL: {thread.Link}");
            sb.AppendLine($"Exported: {now:yyyy-MM-dd HH:mm:ss} UTC");
            sb.AppendLine(new string('-', 80));

            foreach (var node in chronology)
                AppendNode(sb, node, 0);

            var slugPart = thread.Slug ?? threadId;
            var fileName = $"{now:yyyy-MM-dd_HH-mm-ss}_{forum}_{slugPart}.txt";
            return new ThreadChronologyExport(sb.ToString(), fileName);
        }

        private static void AppendNode(StringBuilder sb, CommentChronology node, int depth)
        {
            var indent = new string(' ', depth * 2);
            var author = node.Comment.CommentBody?.Author?.DisplayName
                         ?? node.Comment.CommentBody?.Author?.UserName
                         ?? "Unknown";
            var time = node.Comment.CommentBody?.Time.ToString("yyyy-MM-dd HH:mm") ?? "?";
            var message = node.Comment.CommentBody?.Message?.Raw
                ?.Replace("\r", "").Replace("\n", " ") ?? "";
            sb.AppendLine($"{indent}[{time}] {author}: {message}");

            foreach (var child in node.Children)
                AppendNode(sb, child, depth + 1);
        }
    }
}
