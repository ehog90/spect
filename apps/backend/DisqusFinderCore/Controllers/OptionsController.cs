using System;
using System.Threading.Tasks;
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
        public async Task<ObjectResult> ToggleCommentChecking()
        {
            if (_configService.CommentCheckingEnabled)
            {
                _configService.CommentCheckingEnabled = false;
                await Task.Delay(TimeSpan.FromSeconds(90));
            }
            else
            {
                _configService.CommentCheckingEnabled = true;
            }
            return new OkObjectResult(_configService.CommentCheckingEnabled);
        }
    }
}