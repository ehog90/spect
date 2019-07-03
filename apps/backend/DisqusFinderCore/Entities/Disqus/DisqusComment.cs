using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities
{
    public class DisqusComment
    {
        [DeserializeAs(Name = "numReports")] public long NumberOfReports { get; set; }
        [DeserializeAs(Name = "likes")] public long NumerOfLikes { get; set; }
        [DeserializeAs(Name = "message")] public string FormattedMessage { get; set; }
        [DeserializeAs(Name = "id")] public string Id { get; set; }
        [DeserializeAs(Name = "createdAt")] public DateTime Created { get; set; }
        [DeserializeAs(Name = "author")] public DisqusAuthor Author { get; set; }
        [DeserializeAs(Name = "media")] public IEnumerable<DisqusMedia> Media { get; set; }

        [DeserializeAs(Name = "userScore")] public long UserScore { get; set; }
        [DeserializeAs(Name = "isSpam")] public bool IsSpam { get; set; }

        [DeserializeAs(Name = "isDeletedByAuthor")]
        public bool IsDeletedByAuthor { get; set; }

        [DeserializeAs(Name = "isDeleted")] public bool IsDeleted { get; set; }
        [DeserializeAs(Name = "parent")] public string Parent { get; set; }
        [DeserializeAs(Name = "isApproved")] public bool IsApproved { get; set; }
        [DeserializeAs(Name = "isFlagged")] public bool IsFlagged { get; set; }
        [DeserializeAs(Name = "raw_message")] public string RawMessage { get; set; }

        [DeserializeAs(Name = "isHighlighted")]
        public bool IsHighlighted { get; set; }

        [DeserializeAs(Name = "canVote")] public bool CanVote { get; set; }
        [DeserializeAs(Name = "thread")] public string ThreadId { get; set; }
        [DeserializeAs(Name = "forum")] public string ForumId { get; set; }
        [DeserializeAs(Name = "points")] public long Points { get; set; }

        [DeserializeAs(Name = "moderationLabels")]
        public IEnumerable<string> ModerationLabels { get; set; }

        [DeserializeAs(Name = "isEdited")] public bool IsEdited { get; set; }
    }
}