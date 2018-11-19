namespace DisqusFinderCore.Entities.Intermediate
{
    public class SearchCriteria
    {
        public string UserName { get; set; }
        public string Keyword { get; set; }
        public bool IsSimple { get; set; }
        public string Raw { get; set; }
        public bool AllComments { get; set; }

        public static SearchCriteria GetRawSearchCriteria(string raw)
        {
            return new SearchCriteria {IsSimple = true, AllComments = false, Raw = raw.ToUpperInvariant()};
        }

        public static SearchCriteria GetUserKeywordSearchCriteria(string userName, string keyword)
        {
            var allComments = keyword == "!all";
            return new SearchCriteria
            {
                IsSimple = false,
                AllComments = allComments,
                UserName = userName.ToUpperInvariant(),
                Keyword = keyword.ToUpperInvariant()
            };
        }
    }
}