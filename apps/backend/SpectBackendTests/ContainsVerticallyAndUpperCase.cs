using SpectBackend.Extensions;
using Xunit;

namespace SpectBackendTests
{
    public class ContainsVerticallyAndUpperCaseTests
    {
        [Fact]
        public void TestTransform()
        {
            var str = "egész";
            Assert.Equal("E\nG\nÉ\nS\nZ", str.ToVerticalAndUpperCase());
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