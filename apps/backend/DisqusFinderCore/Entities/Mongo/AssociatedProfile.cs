using System.Collections.Generic;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class AssociatedProfile
    {
        [BsonElement("userId")] public string UserId { get; }

        [BsonElement("associatedTo")] public HashSet<string> AssociatedProfiles { get; }

        public string[] GetAllProfiles()
        {
                var ret = AssociatedProfiles == null ? new List<string>() : new List<string>(AssociatedProfiles);
                ret.Add(UserId);
                return ret.ToArray();
        }

        public AssociatedProfile(string userId, HashSet<string> associatedProfiles)
        {
            UserId = userId;
            AssociatedProfiles = associatedProfiles;
        }

        public AssociatedProfile(string userId)
        {
            UserId = userId;
            AssociatedProfiles = new HashSet<string>();
        }
    }
}