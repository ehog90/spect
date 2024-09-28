using SpectBackend.Extensions;
using Xunit;

namespace SpectBackendTests
{
    public class SlugTests
    {
        [Fact]
        public void TestSlug()
        {
            var str = "Koszos Körmű";
            Assert.Equal("koszos-kormu",str.ToSlug());
        }
        
    }
}