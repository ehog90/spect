using System.Linq;
using DisqusFinderCore.Extensions;
using Xunit;


namespace DisqusFinderCoreTests
{
    public class ContainsVerticallyAndUpperCaseTests
    {
        [Fact]
        public void TestTransform()
        {
            var str = "egész";
            Assert.Equal(str.ToVerticalAndUpperCase(), "E\nG\nÉ\nS\nZ");
        }
        
        [Fact]
        public void TestContains()
        {
            var str = "E\nG\nÉ\nS\nZ";
            Assert.True(str.IsContainsVerticallyAndUpperCase("ész"));
        }
        
        [Fact]
        public void TestNotContains()
        {
            var str = "E\nG\nÉ\nS\nZ";
            Assert.False(str.IsContainsVerticallyAndUpperCase("észg"));
        }
    }
}