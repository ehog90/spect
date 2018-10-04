using System;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities
{
    public class UserSearch
    {
        public string UserId { get; set; }

        public string LastUserName { get; set; }

        public string LastDisplayName { get; set; }

        public DateTime LastSeen { get; set; }


        public static UserSearch FromUserInfo(UserInfo userInfo)
        {
            var knownAs = userInfo.KnownAs.ToList();
            if (!knownAs.Any()) return new UserSearch {UserId = userInfo.UserId, LastSeen = userInfo.LastSeen};
            var lastKnownAs = knownAs.First();
            return new UserSearch
            {
                UserId = userInfo.UserId,
                LastDisplayName = lastKnownAs.DisplayName,
                LastUserName = lastKnownAs.UserName,
                LastSeen = lastKnownAs.LastSeen
            };
        }

        public UserSearch AppendUserInfo(UserInfo userInfo)
        {
            if (UserId == userInfo.UserId)
            {
                var newUserInfo = FromUserInfo(userInfo);
                if (newUserInfo.LastSeen > LastSeen)
                {
                    LastSeen = newUserInfo.LastSeen;
                    LastDisplayName = newUserInfo.LastDisplayName;
                    LastUserName = newUserInfo.LastUserName;
                }
            }

            return this;
        }
    }
}