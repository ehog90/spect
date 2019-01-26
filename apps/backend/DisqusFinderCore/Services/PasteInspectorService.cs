using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using F23.StringSimilarity;

namespace DisqusFinderCore.DisqusFinder
{
    public class PasteInspectorService : IPasteInspectorService
    {
        public PasteInspectorService(IMongoDao mongoDao)
        {
            Worker = new BackgroundWorker {WorkerReportsProgress = true};
            Worker.DoWork += (s, e) =>
            {
                var allComments = mongoDao.GetAllComments().ToArray();
                var d = new NormalizedLevenshtein();
                Console.WriteLine($"Start processing {allComments.Length} comments");
                var stopwatch = new Stopwatch();
                stopwatch.Start();
                var allComparisons = (double) allComments.Length * (allComments.Length - 1) / 2;
                double currentComparisons = 0;
                var percentage = 0;
                var similaritiesDict = new Dictionary<Comment, IEnumerable<Comment>>();
                Parallel.ForEach(allComments, ParallelismSettings.GlobalParallelOptions, (comment, st, primaryIndex) =>
                {
                    var similarities = new List<Comment>();
                    for (long secondIndex = 0; secondIndex < primaryIndex; ++secondIndex)
                    {
                        ++currentComparisons;
                        string longer, shorter;
                        if (allComments[primaryIndex].CommentBody.Message.Raw.Length >
                            allComments[secondIndex].CommentBody.Message.Raw.Length)
                        {
                            longer = allComments[primaryIndex].CommentBody.Message.Raw;
                            shorter = allComments[secondIndex].CommentBody.Message.Raw;
                        }
                        else
                        {
                            longer = allComments[secondIndex].CommentBody.Message.Raw;
                            shorter = allComments[primaryIndex].CommentBody.Message.Raw;
                        }

                        if ((double) shorter.Length / longer.Length >= 0.7)
                        {
                            var levenshteinRatio = d.Similarity(allComments[primaryIndex].CommentBody.Message.Raw,
                                allComments[secondIndex].CommentBody.Message.Raw);
                            if (levenshteinRatio > 0.8) similarities.Add(allComments[secondIndex]);
                        }

                        var currentPercentage = currentComparisons / allComparisons * 100;
                        if ((int) currentPercentage > percentage)
                        {
                            percentage = (int) currentPercentage;
                            Worker.ReportProgress(percentage);
                        }
                    }

                    if (similarities.Any()) similaritiesDict[allComments[primaryIndex]] = similarities;
                });
                Console.WriteLine($"Finished processing {allComments.Length} comments, time: {stopwatch.Elapsed}");
                Console.WriteLine(
                    $"Processed: {currentComparisons}/{allComparisons}, similarities found for {similaritiesDict.Count} comments");
                Worker.ReportProgress(100);
            };
            Worker.ProgressChanged += (s, e) => { Console.WriteLine($"Progress: {e.ProgressPercentage}"); };
            Worker.RunWorkerAsync();
        }

        public BackgroundWorker Worker { get; }
    }
}