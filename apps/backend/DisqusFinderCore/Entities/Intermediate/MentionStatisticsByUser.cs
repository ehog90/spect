using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class MentionStatisticsByUser
    {
        public MinimalUserData User { get; set; }
        public int overallMentions { get; set; }
    }
}