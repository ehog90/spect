using System;
using RestSharp.Deserializers;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusAuthor
    {
        [DeserializeAs(Name = "username")] public string UserName { get; set; }
        [DeserializeAs(Name = "isFollowing")] public bool IsFollowing { get; set; }
        [DeserializeAs(Name = "name")] public string DisplayName { get; set; }

        [DeserializeAs(Name = "disable3rdPartyTrackers")]
        public bool Disable3rdPartyTrackers { get; set; }

        [DeserializeAs(Name = "isPowerContributor")]
        public bool IsPowerContributor { get; set; }

        [DeserializeAs(Name = "joinedAt")] public DateTime Joined { get; set; }
        [DeserializeAs(Name = "about")] public string About { get; set; }
        [DeserializeAs(Name = "isFollowedBy")] public bool IsFollowedBy { get; set; }
        [DeserializeAs(Name = "profileUrl")] public string ProfileUrl { get; set; }
        [DeserializeAs(Name = "url")] public string Url { get; set; }
        [DeserializeAs(Name = "location")] public string Location { get; set; }
        [DeserializeAs(Name = "isPrivate")] public bool IsPrivate { get; set; }
        [DeserializeAs(Name = "signedUrl")] public string SignedUrl { get; set; }
        [DeserializeAs(Name = "isPrimary")] public bool IsPrimary { get; set; }
        [DeserializeAs(Name = "isAnonymous")] public bool IsAnonymous { get; set; }
        [DeserializeAs(Name = "id")] public string Id { get; set; }

        [DeserializeAs(Name = "avatar")] public DisqusAvatar Avatar { get; set; }
        //Avatar
    }
}