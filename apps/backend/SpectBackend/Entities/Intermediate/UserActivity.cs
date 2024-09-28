using System;
using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Utils;

namespace SpectBackend.Entities.Intermediate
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
            Dictionary<long, Dictionary<string, int>> commentStats, FullUserData fullUser,
            string ianaTimeZoneId)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            var byDate = commentStats.Keys.Select(key =>
                    Tuple.Create(TimeZoneInfo.ConvertTimeFromUtc(key.UnixToDateTime(), timeZoneInfo), commentStats[key]))
                .OrderByDescending(x => x.Item1).GroupBy(x => x.Item1.Date).ToList();
            var oldestDate = byDate.Last().Key;
            var userActivity = new UserActivity(fullUser.UserId, ianaTimeZoneId);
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

            if (fullUser.Status != EntityStatus.ALIVE)
            {
                userActivity.DailyActivity = userActivity.DailyActivity.SkipWhile(x => x.isEmpty()).ToList();
            }

            return userActivity;
        }

        public UserActivity(string userId, string ianaTimeZoneId)
        {
            UserId = userId;
            DailyActivity = new List<DailyActivity>();
            IanaTimeZoneId = ianaTimeZoneId;
        }

        public void MergeWith(UserActivity userActivity)
        {
            var dailyActivities = new Dictionary<DateTime, DailyActivity>();
            foreach (var dailyActivity in DailyActivity)
            {
                dailyActivities.Add(dailyActivity.Date.Date, dailyActivity);
            }

            foreach (var dailyActivity in userActivity.DailyActivity)
            {
                if (dailyActivities.ContainsKey(dailyActivity.Date.Date))
                {
                    dailyActivities[dailyActivity.Date.Date].MergeWith(dailyActivity);
                }
                else
                {
                    dailyActivities.Add(dailyActivity.Date.Date, dailyActivity);
                }
            }
            DailyActivity = dailyActivities.ToList().OrderByDescending(x => x.Key).Select(x => x.Value).ToList();
        }
    }

    public class ActivityMetrics
    {
        private Dictionary<string, long>[,] _statsByWeekday;
        private Dictionary<string, long>[] _statsByHour;
        private List<string> _knownForums;


        public List<ActivityMetricsPart> CommentsByForumByWeekdayAndDay { get; }
        public ActivityMetricsPart AllCommentsByWeekdayAndHour { get; }

        public ActivityMetrics(UserActivity userActivity)
        {
            _statsByWeekday = new Dictionary<string, long>[7, 24];
            _statsByHour = new Dictionary<string, long>[24];
            _knownForums = userActivity.ActiveForums.Select(x => x.ForumId).ToList();
            foreach (var dailyActivity in userActivity.DailyActivity)
            {
                for (int hour = 0; hour < dailyActivity.HourlyComments.Length; ++hour)
                {
                    var commentsByHour = dailyActivity.HourlyComments[hour];
                    int dayOfWeek = (int) dailyActivity.Date.DayOfWeek;
                    if (_statsByWeekday[dayOfWeek, hour] == null)
                    {
                        _statsByWeekday[dayOfWeek, hour] = new Dictionary<string, long>();
                    }

                    if (_statsByHour[hour] == null)
                    {
                        _statsByHour[hour] = new Dictionary<string, long>();
                    }

                    var forumId = "_all";

                    if (!_statsByWeekday[dayOfWeek, hour].ContainsKey(forumId))
                    {
                        _statsByWeekday[dayOfWeek, hour][forumId] = commentsByHour;
                    }
                    else
                    {
                        _statsByWeekday[dayOfWeek, hour][forumId] += commentsByHour;
                    }

                    if (!_statsByHour[hour].ContainsKey(forumId))
                    {
                        _statsByHour[hour][forumId] = commentsByHour;
                    }
                    else
                    {
                        _statsByHour[hour][forumId] += commentsByHour;
                    }
                }

                for (int hour = 0; hour < dailyActivity.HourlyCommentsByForum.Length; ++hour)
                {
                    var commentsByHour = dailyActivity.HourlyCommentsByForum[hour];
                    int dayOfWeek = (int) dailyActivity.Date.DayOfWeek;
                    foreach (var (forumId, count) in commentsByHour)
                    {
                        if (!_statsByWeekday[dayOfWeek, hour].ContainsKey(forumId))
                        {
                            _statsByWeekday[dayOfWeek, hour][forumId] = count;
                        }
                        else
                        {
                            _statsByWeekday[dayOfWeek, hour][forumId] += count;
                        }

                        if (!_statsByHour[hour].ContainsKey(forumId))
                        {
                            _statsByHour[hour][forumId] = count;
                        }
                        else
                        {
                            _statsByHour[hour][forumId] += count;
                        }
                    }
                }
            }

            CommentsByForumByWeekdayAndDay = _knownForums.Select(x => GetMetricsPartByForum(x)).ToList();
            AllCommentsByWeekdayAndHour = GetMetricsPartByForum();
        }

        private ActivityMetricsPart GetMetricsPartByForum(string forumId = "_all")
        {
            long[,] byWeekday = new long[7, 24];
            long[] byHour = new long[24];
            for (int weekday = 0; weekday < 7; ++weekday)
            {
                for (int hour = 0; hour < 24; ++hour)
                {
                    byWeekday[weekday, hour] = _statsByWeekday[weekday, hour].ContainsKey(forumId)
                        ? _statsByWeekday[weekday, hour][forumId]
                        : 0;
                }
            }

            for (int hour = 0; hour < 24; ++hour)
            {
                byHour[hour] = _statsByHour[hour].ContainsKey(forumId) ? _statsByHour[hour][forumId] : 0;
            }

            return new ActivityMetricsPart(forumId == "_all" ? null : forumId, byWeekday, byHour);
        }
    }

    public class ActivityMetricsPart
    {
        public string ForumId { get; }
        public long[,] ByWeekday { get; }
        public long[] ByHour { get; }

        public ActivityMetricsPart(string forumId, long[,] byWeekday, long[] byHour)
        {
            ForumId = forumId;
            ByWeekday = byWeekday;
            ByHour = byHour;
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

        public DailyActivity MergeWith(DailyActivity dailyActivity)
        {
            if (dailyActivity.Date.Date == Date.Date)
            {
                for (int i = 0; i < _hourlyComments.Length; ++i)
                {
                    _hourlyComments[i] += dailyActivity.HourlyComments[i];
                    foreach (var otherHourlyActivity in dailyActivity._hourlyCommentsByForum[i])
                    {
                        if (_hourlyCommentsByForum[i].ContainsKey(otherHourlyActivity.Key))
                        {
                            _hourlyCommentsByForum[i][otherHourlyActivity.Key] += otherHourlyActivity.Value;
                        }
                        else
                        {
                            _hourlyCommentsByForum[i][otherHourlyActivity.Key] = otherHourlyActivity.Value;
                        }
                    }
                }
            }

            return this;
        }
    }
}