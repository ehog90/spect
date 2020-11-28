using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/ai-experiments")]
    public class AiExperimentsController
    {
        private readonly IMongoDao _mongoDao;

        public AiExperimentsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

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