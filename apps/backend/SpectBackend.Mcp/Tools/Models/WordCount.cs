using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("How often a word occurs in a user's comments.")]
public sealed record WordCount(
    [property: Description("The word, stemmed when Hungarian stemming was requested.")]
    string Word,
    [property: Description("Number of occurrences of the word in the analysed comments.")]
    int Count);
