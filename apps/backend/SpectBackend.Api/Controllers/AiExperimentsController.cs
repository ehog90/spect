using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Experimental AI-assisted comment analysis endpoints.</summary>
    [Route("/api/ai-experiments")]
    public class AiExperimentsController
    {
        private readonly IMongoDao _mongoDao;

        public AiExperimentsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        /// <summary>Returns questions and answers where a specific user provided the answers.</summary>
        /// <param name="answerUserId">Disqus user ID of the answering user.</param>
        /// <param name="limit">Maximum number of Q&amp;A pairs to return (default 1000).</param>
        [HttpGet("questions-and-answers/{answerUserId}")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetQuestionsAndAnswersForAnUserAnswered(
            CancellationToken cancellationToken,
            [FromRoute] string answerUserId, [FromQuery] int limit = 1000)
        {
            var result =
                await _mongoDao.GetCommentsForAnAnsweringUsersAsync(cancellationToken, answerUserId, limit);
            return new OkObjectResult(result);
        }
    }
}