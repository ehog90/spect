using System;
using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Utils;
using Microsoft.EntityFrameworkCore.Internal;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class UserActivity
    {
        public string UserId { get; }
        public List<DailyActivity> DailyActivity { get; set; }
        public string IanaTimeZoneId { get; }
        public int AllComments => DailyActivity.Sum(x => x.AllComments);
        public int MaxCommentCount => DailyActivity.Max(x => x.HourlyComments.Max());

        public IEnumerable<ForumAndCount> ActiveForums
        {
            get
            {
                return DailyActivity.SelectMany(x => x.HourlyCommentsByForum)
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
                    }).ToList().Select(x => new ForumAndCount {ForumId = x.Key, CommentsCount = x.Value})
                    .OrderByDescending(x => x.CommentsCount);
            }
        }

        public static UserActivity GetActivityForUserFromUsersData(
            Dictionary<long, Dictionary<string, int>> commentStats, UserMongo user,
            string ianaTimeZoneId)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            var byDate = commentStats.Keys.Select(key =>
                    Tuple.Create(TimeZoneInfo.ConvertTimeFromUtc(key.ToDateTime(), timeZoneInfo), commentStats[key]))
                .OrderByDescending(x => x.Item1).GroupBy(x => x.Item1.Date).ToList();
            var oldestDate = byDate.Last().Key;
            var userActivity = new UserActivity(user.UserId, ianaTimeZoneId);
            var currentDate = oldestDate;
            var todayDate = DateTime.Now.Date;
            do
            {
                var onThisDay = byDate.FirstOrDefault(x => x.Key.Date == currentDate.Date);
                if (onThisDay != null)
                {
                    var dailyActivity = new DailyActivity(currentDate);
                    dailyActivity.AddStatEntries(onThisDay);
                    userActivity.DailyActivity.Insert(0, dailyActivity);
                }
                else
                {
                    userActivity.DailyActivity.Insert(0, new DailyActivity(currentDate));
                }

                currentDate = currentDate.AddDays(1);
            } while (currentDate <= todayDate);

            if (user.Status != EntityStatus.ALIVE)
            {
                userActivity.DailyActivity = userActivity.DailyActivity.SkipWhile(x => x.isEmpty()).ToList();
            }

            return userActivity;
        }

       /* public void AppendActivity(UserActivity other)
        {
            var recentDate1 = DailyActivity.Any() ? DailyActivity[0].Date : DateTime.Now.Date;
            var recentDate2 = other.DailyActivity.Any() ? other.DailyActivity[0].Date : DateTime.Now.Date;
            var oldestDate1 = DailyActivity.Any() ? DailyActivity.Last().Date : DateTime.Now.Date;
            var oldestDate2 = other.DailyActivity.Any() ? other.DailyActivity.Last().Date : DateTime.Now.Date;

            var firstDate = recentDate1 >= recentDate2 ? recentDate1 : recentDate2;
            var oldestDate = oldestDate1 >= oldestDate2 ? oldestDate1 : oldestDate2;

            var currentDate = oldestDate;

            do
            {
                if ()
                
                
                
                currentDate = currentDate.AddDays(1);
            } while (currentDate <= oldestDate)
        }*/


        public UserActivity(string userId, string ianaTimeZoneId)
        {
            UserId = userId;
            DailyActivity = new List<DailyActivity>();
            IanaTimeZoneId = ianaTimeZoneId;
        }
    }
}

public class DailyActivity
{
    private int[] _hourlyComments;
    private Dictionary<string, int>[] _hourlyCommentsByForum;
    public DateTime Date { get; }
    public int[] HourlyComments => _hourlyComments;
    public Dictionary<string, int>[] HourlyCommentsByForum => _hourlyCommentsByForum;
    public int AllComments => HourlyComments.Sum(x => x);
    public int DayOfWeek { get; }

    public DailyActivity(DateTime date)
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

    public void AddStatEntry(Tuple<DateTime, Dictionary<string, int>> entry)
    {
        var date = entry.Item1;
        if (date.Date == Date)
        {
            entry.Item2.ToList().ForEach(item =>
            {
                if ("_all" == item.Key)
                {
                    _hourlyComments[date.Hour] += item.Value;
                }
                else
                {
                    if (!_hourlyCommentsByForum[date.Hour].ContainsKey(item.Key))
                    {
                        _hourlyCommentsByForum[date.Hour][item.Key] = item.Value;
                    }
                    else
                    {
                        _hourlyCommentsByForum[date.Hour][item.Key] += item.Value;
                    }
                }
            });
        }
    }

    public bool isEmpty()
    {
        return !_hourlyComments.Any(x => x > 0);
    }

    public void AddStatEntries(IEnumerable<Tuple<DateTime, Dictionary<string, int>>> entries)
    {
        foreach (var entry in entries)
        {
            AddStatEntry(entry);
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