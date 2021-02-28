using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Microservice
{
    public class RedisUserRequest
    {
        public HashSet<string> UserIds { get; set; }
    }
    
    public class RedisUserResponse
    {
        public List<UserData> Users { get; set; }
    }
}