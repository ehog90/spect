using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class WatchedForum
    {
        [JsonIgnore] [BsonIgnoreIfDefault] public ObjectId Id { get; set; }

        [BsonElement("disqusId")] [Required] public string DisqusID { get; set; }

        [BsonElement("name")] [Required] public string Name { get; set; }

        [BsonElement("deactivated")] public bool Deactivated { get; set; }

        /// <summary>The spect-ai-pipeline steps switched on for the forum (each step is a Claude call per comment).
        /// Null: all off.</summary>
        [BsonElement("aiPipeline")] [BsonIgnoreIfNull] public AiPipelineFlags AiPipeline { get; set; }

        [BsonElement("visualData")] [Required] public WatchedForumVisualData VisualData { get; set; }
    }

    /// <summary>Which steps of spect-ai-pipeline run on a forum's comments. A missing step is off.</summary>
    [BsonIgnoreExtraElements]
    public class AiPipelineFlags
    {
        /// <summary>The steps, as named in the <c>aiPipeline</c> field and in the API paths.</summary>
        public static readonly IReadOnlySet<string> Steps = new HashSet<string> { "geolocation" };

        /// <summary>Finds the places named in the comments and geocodes them (<c>geo</c> of the comment).</summary>
        [BsonElement("geolocation")] public bool Geolocation { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class WatchedForumVisualData
    {
        [BsonElement("bgColor")] [Required] public string BackgroundColor { get; set; }

        [BsonElement("fgColor")] [Required] public string ForegroundColor { get; set; }

        [BsonElement("icon")] public string Icon { get; set; }
    }
}