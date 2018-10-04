using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography.X509Certificates;
using DisqusFinderCore.Entities.Mongo;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class UserActivity
    {
        public string UserId { get; }
        public List<UserDailyActivity> UserDailyActivity { get; }
        public string IanaTimeZoneId { get; }

        public int AllComments => UserDailyActivity.Sum(x => x.AllComments);

        public int MaxCommentCount => UserDailyActivity.Max(x => x.HourlyComments.Max());


        public IEnumerable<ForumAndCount> ActiveForums
        {
            get
            {
                return UserDailyActivity.SelectMany(x => x.HourlyCommentsByForum)
                    .Aggregate(new Dictionary<string, int>(), (aggregated, current) =>
                    {
                        foreach (var entry in current)
                        {
                            if (!aggregated.ContainsKey(entry.Key))
                            {
                                aggregated[entry.Key] = entry.Value;
                            }
                            else
                            {
                                aggregated[entry.Key] += entry.Value;
                            }
                        }

                        return aggregated;
                    }).ToList().Select(x => new ForumAndCount {ForumId = x.Key, CommentsCount = x.Value}).OrderByDescending(x => x.CommentsCount);
            }
        }

        public UserActivity(string userId, string ianaTimeZoneId)
        {
            UserId = userId;
            UserDailyActivity = new List<UserDailyActivity>();
            IanaTimeZoneId = ianaTimeZoneId;
        }
    }
}

public class UserDailyActivity
{
    private int[] _hourlyComments;
    private Dictionary<string, int>[] _hourlyCommentsByForum;
    public DateTime Date { get; }
    public int[] HourlyComments => _hourlyComments;
    public Dictionary<string, int>[] HourlyCommentsByForum => _hourlyCommentsByForum;
    public int AllComments => HourlyComments.Sum(x => x);
    public int DayOfWeek { get; }

    public UserDailyActivity(DateTime date)
    {
        _hourlyComments = new int[24];
        _hourlyCommentsByForum = new Dictionary<string, int>[24];
        for (int i = 0; i < _hourlyCommentsByForum.Length; ++i)
        {
            _hourlyCommentsByForum[i] = new Dictionary<string, int>();
        }

        Date = date.Date;
        DayOfWeek = (int) Date.DayOfWeek;
    }


    public int this[int index]
    {
        get => _hourlyComments[index % 24];
        set
        {
            if (value >= 0)
            {
                _hourlyComments[index % 24] = value;
            }
        }
    }

    public void AddComment(Comment comment)
    {
        var date = comment.CommentBody.Time;
        if (date.Date == Date)
        {
            _hourlyComments[date.Hour] += 1;
            if (!_hourlyCommentsByForum[date.Hour].ContainsKey(comment.ForumId))
            {
                _hourlyCommentsByForum[date.Hour][comment.ForumId] = 1;
            }
            else
            {
                _hourlyCommentsByForum[date.Hour][comment.ForumId] += 1;
            }
        }
    }

    public void AddComments(IEnumerable<Comment> comments)
    {
        foreach (var comment in comments)
        {
            AddComment(comment);
        }
    }
}