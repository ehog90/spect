using System.Collections.Generic;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace Rest
{
    [Route("/api/blocking/users")]
    public class BlockedUsersController : Controller
    {
        private IMongoDAO _mongoDao;


        public BlockedUsersController(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
        }


        [HttpGet("")]
        public IEnumerable<BlockedUser> GetAllBlockedUsers()
        {
            return _mongoDao.GetAllBlockedUsers();
        }

        [HttpPost("")]
        public IEnumerable<BlockedUser> GetBlockedUsers([FromBody] UserIdsRequest userIds)
        {
            return _mongoDao.GetBlockedUsers(userIds.UserIds);
        }

        [HttpGet("{userId}")]
        public BlockedUser GetBlockedUser([FromRoute] string userId)
        {
            return _mongoDao.GetBlockedUser(userId);
        }

        [HttpPost("{userId}")]
        public void AddBlockedUser([FromRoute] string userId)
        {
            _mongoDao.AddBlockedUser(userId);
        }

        [HttpDelete("{userId}")]
        public void RemoveBlockedUser([FromRoute] string userId)
        {
            _mongoDao.RemoveBlockedUser(userId);
        }
    }
}