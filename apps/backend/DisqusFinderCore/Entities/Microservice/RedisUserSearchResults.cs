using System.Collections.Generic;
using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities.Microservice
{
    public class RedisUserSearchResults
    {
        [DeserializeAs(Name = "userIds")] public List<string> UserIDs { get; set; }

        [DeserializeAs(Name = "keys")] public List<string> Keys { get; set; }
    }
}