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

        /// <summary>True when the localizer looks for places in the forum's comments (each comment is a Claude call).</summary>
        [BsonElement("geolocatable")] public bool Geolocatable { get; set; }

        [BsonElement("visualData")] [Required] public WatchedForumVisualData VisualData { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class WatchedForumVisualData
    {
        [BsonElement("bgColor")] [Required] public string BackgroundColor { get; set; }

        [BsonElement("fgColor")] [Required] public string ForegroundColor { get; set; }

        [BsonElement("icon")] public string Icon { get; set; }
    }
}