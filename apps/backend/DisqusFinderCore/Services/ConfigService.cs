using System.Collections.Generic;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class ConfigService : IConfigService
    {
        private static readonly string K_COMMENT_CHECKING_ENABLED = "commentCheckingEnabled";
        private static readonly Dictionary<string, string> _settingsDictionary = new Dictionary<string, string>();

        public ConfigService()
        {
            _settingsDictionary[K_COMMENT_CHECKING_ENABLED] = "true";
        }

        public bool CommentCheckingEnabled
        {
            get
            {
                if (_settingsDictionary.ContainsKey(K_COMMENT_CHECKING_ENABLED))
                {
                    return _settingsDictionary[K_COMMENT_CHECKING_ENABLED] == "true";
                }
                return true;
            }
            set
            {
                if (value)
                {
                    _settingsDictionary[K_COMMENT_CHECKING_ENABLED] = "true";
                }
                else
                {
                    _settingsDictionary[K_COMMENT_CHECKING_ENABLED] = "false";
                }
            }
        }
    }
}