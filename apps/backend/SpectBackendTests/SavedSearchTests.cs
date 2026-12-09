using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Bson;
using Moq;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Interfaces;
using SpectBackend.Services;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class SavedSearchTests
    {
        private static SavedSearchCreateRequest Request(
            string name = " Regor ",
            string[] texts = null,
            string[] userIds = null,
            string[] forumIds = null,
            string op = "OR")
        {
            return new SavedSearchCreateRequest
            {
                Name = name,
                Query = new SavedSearchQuery
                {
                    Texts = new List<string>(texts ?? ["regor"]),
                    UserIds = new List<string>(userIds ?? []),
                    ForumIds = new List<string>(forumIds ?? []),
                    Op = op
                }
            };
        }

        [Fact]
        public void Normalize_TrimsNameDeduplicatesIdsAndKeepsTextsUntouched()
        {
            var request = Request(texts: [" É\nS\nZ ", "a"], userIds: ["1", "2", "1"], forumIds: ["f", "f"]);

            Assert.True(SavedSearchValidator.TryNormalize(request, out var name, out var query, out _));

            Assert.Equal("Regor", name);
            Assert.Equal(new[] { " É\nS\nZ ", "a" }, query.Texts);
            Assert.Equal(new[] { "1", "2" }, query.UserIds);
            Assert.Equal(new[] { "f" }, query.ForumIds);
        }

        [Fact]
        public void Normalize_RequiresTextOrUser()
        {
            var request = Request(texts: [], userIds: [], forumIds: ["f"]);

            Assert.False(SavedSearchValidator.TryNormalize(request, out _, out _, out var errors));
            Assert.Contains("query", errors.Keys);
        }

        [Theory]
        [InlineData("")]
        [InlineData("  ")]
        public void Normalize_RejectsBlankName(string value)
        {
            Assert.False(SavedSearchValidator.TryNormalize(Request(name: value), out _, out _, out var errors));
            Assert.Contains("name", errors.Keys);
        }

        [Theory]
        [InlineData("")]
        [InlineData("and")]
        public void Normalize_RejectsBadOperator(string op)
        {
            Assert.False(SavedSearchValidator.TryNormalize(Request(op: op), out _, out _, out var errors));
            Assert.Contains("query.op", errors.Keys);
        }

        [Fact]
        public void Normalize_RejectsBlankAndTooLongTexts()
        {
            Assert.False(SavedSearchValidator.TryNormalize(Request(texts: ["ok", "  "]), out _, out _, out _));
            Assert.False(SavedSearchValidator.TryNormalize(Request(texts: [new string('a', 501)]), out _, out _,
                out _));
            Assert.True(SavedSearchValidator.TryNormalize(Request(texts: [new string('a', 500)]), out _, out _,
                out _));
        }

        [Fact]
        public void Hash_IgnoresOrderAndOperatorWithFewerThanTwoTexts()
        {
            var a = new SavedSearchQuery
                { Texts = ["x"], UserIds = ["2", "1"], ForumIds = ["b", "a"], Op = "OR" };
            var b = new SavedSearchQuery
                { Texts = ["x"], UserIds = ["1", "2"], ForumIds = ["a", "b"], Op = "AND" };

            Assert.Equal(SavedSearchValidator.ComputeQueryHash(a), SavedSearchValidator.ComputeQueryHash(b));
            Assert.Matches("^[0-9a-f]{64}$", SavedSearchValidator.ComputeQueryHash(a));
        }

        [Fact]
        public void Hash_DistinguishesOperatorWithTwoTextsAndTextCase()
        {
            var or = new SavedSearchQuery { Texts = ["x", "y"], Op = "OR" };
            var and = new SavedSearchQuery { Texts = ["y", "x"], Op = "AND" };
            var upper = new SavedSearchQuery { Texts = ["X", "y"], Op = "OR" };

            Assert.NotEqual(SavedSearchValidator.ComputeQueryHash(or), SavedSearchValidator.ComputeQueryHash(and));
            Assert.NotEqual(SavedSearchValidator.ComputeQueryHash(or), SavedSearchValidator.ComputeQueryHash(upper));
        }

        [Fact]
        public void Hash_MatchesCanonicalJson()
        {
            var query = new SavedSearchQuery { Texts = ["b", "a"], UserIds = ["1"], ForumIds = ["f"], Op = "OR" };
            var expected = Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(
                System.Text.Encoding.UTF8.GetBytes("{\"f\":[\"f\"],\"op\":\"OR\",\"t\":[\"a\",\"b\"],\"u\":[\"1\"]}")));

            Assert.Equal(expected, SavedSearchValidator.ComputeQueryHash(query));
        }

        private static (SavedSearchService Service, Mock<IMongoDao> Dao) CreateService()
        {
            var dao = new Mock<IMongoDao>();
            var time = new FixedTimeProvider(new DateTimeOffset(2026, 11, 23, 15, 4, 5, 123, TimeSpan.Zero));
            return (new SavedSearchService(dao.Object, time), dao);
        }

        private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
        {
            public override DateTimeOffset GetUtcNow() => now;
        }

        [Fact]
        public async Task Create_InsertsNewSearchWithZeroUses()
        {
            var (service, dao) = CreateService();
            dao.Setup(x => x.TryInsertSavedSearchAsync(It.IsAny<SavedSearch>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(true);

            var result = await service.CreateAsync(Request());

            Assert.Equal(SavedSearchCreateStatus.Created, result.Status);
            Assert.Equal("Regor", result.SavedSearch.Name);
            Assert.Null(result.SavedSearch.LastUsedAt);
            Assert.Equal(0, result.SavedSearch.UseCount);
            Assert.Equal(new DateTime(2026, 11, 23, 15, 4, 5, 123, DateTimeKind.Utc), result.SavedSearch.CreatedAt);
        }

        [Fact]
        public async Task Create_ReturnsExistingWithoutChangingTheName()
        {
            var (service, dao) = CreateService();
            dao.Setup(x => x.GetSavedSearchByQueryHashAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(new SavedSearch
                {
                    Id = ObjectId.GenerateNewId(), Name = "Old", Texts = ["regor"], UserIds = [], ForumIds = [],
                    Op = "OR"
                });

            var result = await service.CreateAsync(Request(name: "New"));

            Assert.Equal(SavedSearchCreateStatus.Existing, result.Status);
            Assert.Equal("Old", result.SavedSearch.Name);
            dao.Verify(x => x.TryInsertSavedSearchAsync(It.IsAny<SavedSearch>(), It.IsAny<CancellationToken>()),
                Times.Never);
        }

        [Fact]
        public async Task Create_LoadsExistingWhenInsertLosesRace()
        {
            var (service, dao) = CreateService();
            var existing = new SavedSearch
            {
                Id = ObjectId.GenerateNewId(), Name = "Winner", Texts = ["regor"], UserIds = [], ForumIds = [],
                Op = "OR"
            };
            dao.SetupSequence(x => x.GetSavedSearchByQueryHashAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync((SavedSearch)null)
                .ReturnsAsync(existing);
            dao.Setup(x => x.TryInsertSavedSearchAsync(It.IsAny<SavedSearch>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(false);

            var result = await service.CreateAsync(Request());

            Assert.Equal(SavedSearchCreateStatus.Existing, result.Status);
            Assert.Equal("Winner", result.SavedSearch.Name);
        }

        [Fact]
        public async Task Create_RejectsNewSearchAtTheLimit()
        {
            var (service, dao) = CreateService();
            dao.Setup(x => x.CountSavedSearchesAsync(It.IsAny<CancellationToken>()))
                .ReturnsAsync(SavedSearchService.MaxSavedSearches);

            var result = await service.CreateAsync(Request());

            Assert.Equal(SavedSearchCreateStatus.LimitReached, result.Status);
        }

        [Fact]
        public async Task Create_ReturnsValidationErrors()
        {
            var (service, _) = CreateService();

            var result = await service.CreateAsync(Request(texts: [], userIds: []));

            Assert.Equal(SavedSearchCreateStatus.Invalid, result.Status);
            Assert.Contains("query", result.Errors.Keys);
        }

        [Fact]
        public async Task DeleteAndUse_TreatMalformedIdsAsMissing()
        {
            var (service, dao) = CreateService();

            await service.DeleteAsync("not-an-id");

            Assert.False(await service.RecordUseAsync("not-an-id"));
            dao.Verify(x => x.DeleteSavedSearchAsync(It.IsAny<ObjectId>(), It.IsAny<CancellationToken>()),
                Times.Never);
        }
    }
}
