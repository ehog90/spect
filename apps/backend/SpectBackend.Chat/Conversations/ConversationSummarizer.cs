using System.Text.Json;
using Anthropic;
using Anthropic.Models.Beta.Messages;

namespace SpectBackend.Chat.Conversations;

/// <summary>
/// Writes the short summary a conversation is listed under, from its first prompt and the answer to it (the prompt alone can
/// be misleading). It is one small call with the chat model at low effort, run after the first answer.
/// </summary>
public sealed class ConversationSummarizer(AnthropicClient anthropic, ChatOptions options,
    ILogger<ConversationSummarizer> logger)
{
    private const int MaxLength = 120;

    private const string Instructions =
        "Summarise what the conversation is about (the user's first message and the answer to it) in at most 8 words, in the language of their message, as a title for a " +
        "list of conversations. Write the title only: no quotes, no full stop at the end, no answer to the question.";

    /// <summary>The summary; the start of the message when the call fails or returns nothing.</summary>
    public async Task<string> SummarizeAsync(string firstMessage, string answer, CancellationToken cancellationToken)
    {
        try
        {
            var message = await anthropic.Beta.Messages.Create(new MessageCreateParams
            {
                Model = options.Model,
                // Room for the (adaptive) thinking as well; low effort keeps it short.
                MaxTokens = 2000,
                System = Instructions,
                Messages = [new BetaUserMessageParam { Content = $"User:\n{firstMessage}\n\nAnswer:\n{Truncate(answer)}" }],
                OutputConfig = BetaOutputConfig.FromRawUnchecked(new Dictionary<string, JsonElement>
                {
                    ["effort"] = JsonSerializer.SerializeToElement("low")
                })
            }, cancellationToken);
            var text = string.Concat(message.Content
                .Select(block => block.TryPickText(out var textBlock) ? textBlock.Text : null)
                .OfType<string>());
            if (message.StopReason?.Raw() != "refusal" && Clean(text) is { Length: > 0 } summary)
            {
                return summary;
            }
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            logger.LogWarning(exception, "Could not summarise the conversation");
        }

        return Clean(firstMessage) ?? "";
    }

    private static string Truncate(string text) => text.Length <= 2000 ? text : text[..2000];

    private static string? Clean(string text)
    {
        var line = text.Trim().Split('\n', 2)[0].Trim().Trim('"', '\'', '„', '”', '“').TrimEnd('.').Trim();
        if (line.Length == 0)
        {
            return null;
        }

        return line.Length <= MaxLength ? line : line[..(MaxLength - 1)].TrimEnd() + "…";
    }
}
