using System.Collections.Generic;
using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities.Microservice
{
    public class RedisUserSearchResults
    {
        public List<string> UserIDs { get; set; }

        public List<string> Keys { get; set; }
    }
}