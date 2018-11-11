using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("api/options")]
    public class OptionsController : Controller
    {
        private IConfigService _configService;

        public OptionsController(IConfigService configService)
        {
            _configService = configService;
        }

      
        [HttpGet("comment-checking")]
        public bool GetCommentCheckingState()
        {
            return _configService.CommentCheckingEnabled;
        }

        [HttpPut("comment-checking")]
        public bool ToggleCommentChecking()
        {
            _configService.CommentCheckingEnabled = !_configService.CommentCheckingEnabled;
            return _configService.CommentCheckingEnabled;
        }
    }
}