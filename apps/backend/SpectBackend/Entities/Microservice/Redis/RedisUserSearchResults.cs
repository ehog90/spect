using System.Collections.Generic;

namespace SpectBackend.Entities.Microservice.Redis
{
    public class RedisUserSearchResults
    {
        public List<string> UserIDs { get; set; }

        public List<string> Keys { get; set; }
    }
}