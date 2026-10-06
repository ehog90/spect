using System.Collections.Generic;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Microservice.Redis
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