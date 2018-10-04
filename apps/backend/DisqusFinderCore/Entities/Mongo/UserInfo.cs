using System;
using System.Collections.Generic;
using System.Linq;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class UserInfo
    {
        private IEnumerable<UserInfoEntry> _knownAs;

        public DateTime LastSeen;

        [BsonElement("userId")] public string UserId;

        [BsonElement("knownAs")]
        public IEnumerable<UserInfoEntry> KnownAs
        {
            get => _knownAs;
            set
            {
                if (value != null || value.Any())
                {
                    _knownAs = value.OrderByDescending(x => x.LastSeen);
                    LastSeen = _knownAs.FirstOrDefault().LastSeen;
                }
            }
        }
    }

    [BsonIgnoreExtraElements]
    public class UserInfoEntry
    {
        private IEnumerable<UserForumEntry> _forums;


        [BsonElement("displayName")] public string DisplayName { get; set; }

        [BsonElement("userName")] public string UserName { get; set; }

        [BsonElement("lastSeen")] public DateTime LastSeen { get; set; }

        [BsonElement("activeIn")]
        public IEnumerable<UserForumEntry> Forums
        {
            get => _forums;
            set { _forums = value.OrderByDescending(x => x.LastSeen); }
        }
    }

    [BsonIgnoreExtraElements]
    public class UserForumEntry
    {
        [BsonElement("forumId")] public string ForumId { get; set; }

        [BsonElement("lastSeen")] public DateTime LastSeen { get; set; }

        [BsonElement("commentsSaved")] public int CommentsSaved { get; set; }
    }
}