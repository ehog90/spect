using System.Collections.Generic;
using System.Collections.Immutable;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.StaticData;

namespace DisqusFinderCore.Entities.RestRequests
{
    public class EssentialData
    {
        public ImmutableList<WatchToken> RegorTokens => MentionData.MentionTokens.ToImmutableList();
        public ImmutableList<WatchToken> RegorDoxTokens => MentionData.DoxTokens.ToImmutableList();
        public ImmutableList<WatchToken> RegorAllTokens => MentionData.AllTokens.ToImmutableList();
        public ISet<string> RegorExcludedTokens => MentionData.ExcludeTokens.ToImmutableSortedSet();
        public bool UserNameCacheUpdating { get; set; }
        public List<WatchedForum> WatchedForums { get; set; }
    }

    public class WatchToken
    {
        public string Token { get; }

        public TokenKind TokenKind { get; }

        public WatchToken(string token, TokenKind tokenKind)
        {
            Token = token;
            TokenKind = tokenKind;
        }

        public static WatchToken Of(string token, TokenKind tokenKind = TokenKind.CONTAINS)
        {
            return new WatchToken(token, tokenKind);
        }
    }

    public enum TokenKind
    {
        CONTAINS,
        WORD
    }
}