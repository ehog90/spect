namespace SpectBackend.Entities.Intermediate
{
    // Matches the frontend LiveTypingBody wire format, published to the "typing_raw" topic.
    public sealed record TypingSignal
    {
        public bool Typing { get; init; }

        public string Post { get; init; }

        public string Thread { get; init; }
    }
}
