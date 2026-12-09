using System.Collections.Generic;
using SpectBackend.Entities.RestRequests;

namespace SpectBackend.StaticData
{
    public static class MentionData
    {
        public static readonly WatchToken[] DoxTokens =
        {
            WatchToken.Of("ujj bence"),
            WatchToken.Of("bence ujj"),
            WatchToken.Of("ehog90"),
            WatchToken.Of("ehog.hu"),
            WatchToken.Of("körösfői u."),
            WatchToken.Of("ujj consulting"),
            WatchToken.Of("körösfői utca"),
            WatchToken.Of("korosfoi u."),
            WatchToken.Of("korosfoi uca"),
            WatchToken.Of("benceujj"),
            WatchToken.Of("ujjbence"),
            WatchToken.Of("66LPP"),
            WatchToken.Of("bence.ujj"),
            WatchToken.Of("ujj.bence"),
        };

        public static readonly WatchToken[] MentionTokens =
        {
            WatchToken.Of("regor"),
            WatchToken.Of("r3gor"),
            WatchToken.Of("r3g0r"),
            WatchToken.Of("регор"),
            WatchToken.Of("reg*r"),
            WatchToken.Of("búzgor"),
            WatchToken.Of("robur"),
            WatchToken.Of("cuculi"),
            WatchToken.Of("regospy"),
            WatchToken.Of("regospect"),
            WatchToken.Of("redzsi"),
            WatchToken.Of("robúr"),
            WatchToken.Of("románauti"),
            WatchToken.Of("román-auti"),
            WatchToken.Of("romanauti"),
            WatchToken.Of("roman-auti"),
            WatchToken.Of("recsgor"),
            WatchToken.Of("®ecsgo®"),
            WatchToken.Of("redzs", TokenKind.WORD),
            WatchToken.Of("pedor", TokenKind.WORD),
            WatchToken.Of("pedornak", TokenKind.WORD),
            WatchToken.Of("recsi", TokenKind.WORD),
            WatchToken.Of("recsike", TokenKind.WORD),
            WatchToken.Of("recsivel", TokenKind.WORD),
            WatchToken.Of("recsikenek", TokenKind.WORD),
            WatchToken.Of("recsikének", TokenKind.WORD),
            WatchToken.Of("recsiből", TokenKind.WORD),
            WatchToken.Of("recsátor", TokenKind.WORD),
            WatchToken.Of("recsykeh", TokenKind.WORD),
            WatchToken.Of("recsikeh", TokenKind.WORD),
            WatchToken.Of("recsihez", TokenKind.WORD),
            WatchToken.Of("recsító", TokenKind.WORD),
            WatchToken.Of("recsito", TokenKind.WORD),
            WatchToken.Of("recsitó", TokenKind.WORD),
            WatchToken.Of("recsinél", TokenKind.WORD),
            WatchToken.Of("recsinel", TokenKind.WORD),
            WatchToken.Of("spect", TokenKind.WORD)
        };

        public static readonly string[] ExcludeTokens = { "gregor" };

        public static WatchToken[] AllTokens;

        static MentionData()
        {
            var allTokens = new List<WatchToken>();
            allTokens.AddRange(DoxTokens);
            allTokens.AddRange(MentionTokens);
            AllTokens = allTokens.ToArray();
        }
    }
}