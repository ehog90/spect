using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    public class MentionStatisticsByUser
    {
        public MinimalUserData User { get; set; }
        public int overallMentions { get; set; }
    }
}