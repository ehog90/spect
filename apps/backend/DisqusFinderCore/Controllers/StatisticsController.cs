using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/forum-stats")]
    [Obsolete]
    public class StatisticsController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public StatisticsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("overall")]
        public async Task<WatchRuleAndStat> GetForumStatistics(CancellationToken cancellationToken,
            [FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            return await _mongoDao.GetForumStatisticsAsync(cancellationToken, timeSpan);
        }

        [HttpGet("by-slug/{slug}")]
        public async Task<WatchRuleAndStat> GetForumStatisticsBySlug(CancellationToken cancellationToken,
            [FromRoute] string slug, [FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            return await _mongoDao.GetForumStatisticsAsync(cancellationToken, timeSpan, StatisticsType.WATCH_RULE,
                slug);
        }

        [HttpGet("regorings-by-user-last-week")]
        public async Task<List<MentionStatisticsByUser>> GetRegoringStatisticsByUserLastWeek(
            CancellationToken cancellationToken)
        {
            var regorings = await _mongoDao.GetLatestRegoringsAsync(cancellationToken, TimeSpan.FromDays(7));
            var userData = regorings.GroupBy(x => x.CommentBody.Author.UserId).AsParallel().Select(async gr =>
            {
                var user = await _mongoDao.GetUserAsync(gr.Key);
                return new MentionStatisticsByUser {overallMentions = gr.Count(), User = user};
            });
            return userData.Select(x => x.Result).OrderByDescending(x => x.overallMentions).ToList();
        }
    }
}