using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using MongoDB.Driver;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Extensions
{
    public static class CommentFormatterExtensions
    {
        public static Tuple<string, AuthorBody> FormatForFile(this IAsyncCursor<Comment> cursor,
            bool generateUserStatistics, IEnumerable<string> keywords = null)
        {
            var builder = new StringBuilder();
            AuthorBody userInfo = null;
            int i = 1;
            var userDictionary = new Dictionary<string, int>();
            while (cursor.MoveNext())
                foreach (var commentWithMatch in cursor.Current)
                {
                    if (commentWithMatch?.CommentBody?.Author != null)
                    {
                        var key =
                            $"{commentWithMatch.CommentBody.Author.DisplayName} ({commentWithMatch.CommentBody.Author.UserName}, User ID: {commentWithMatch.CommentBody.Author.UserId})";
                        if (userDictionary.ContainsKey(key))
                        {
                            userDictionary[key] += 1;
                        }
                        else
                        {
                            userDictionary[key] = 1;
                        }

                        if (userInfo == null) userInfo = commentWithMatch.CommentBody?.Author;
                        builder.Append(commentWithMatch.ToRawString(i));
                        ++i;
                    }
                }

            if (generateUserStatistics)
            {
                var userStringBuilder = new StringBuilder();
                userStringBuilder.AppendLine("Statisztika felhasználónként: ");
                userStringBuilder.AppendLine();
                foreach (var keyValuePair in userDictionary.OrderByDescending(x => x.Value))
                {
                    userStringBuilder.AppendLine(
                        $"{keyValuePair.Key}: {keyValuePair.Value} db ");
                }

                userStringBuilder.AppendLine();
                userStringBuilder.AppendLine();
                builder.Insert(0, "Kommentek:\n");
                builder.Insert(0, "");
                builder.Insert(0, userStringBuilder);
            }

            if (keywords != null)
            {
                var keywordsStringBuilder = new StringBuilder();
                keywordsStringBuilder.Append("Tartalmazott kulcsszavak: ");
                foreach (var keyword in keywords)
                {
                    keywordsStringBuilder.Append(keyword);
                    keywordsStringBuilder.Append(", ");
                }

                keywordsStringBuilder.Remove(keywordsStringBuilder.Length - 2, 2);
                keywordsStringBuilder.AppendLine();
                keywordsStringBuilder.AppendLine();
                builder.Insert(0, keywordsStringBuilder);
            }

            return Tuple.Create(builder.ToString(), userInfo);
        }
    }
}