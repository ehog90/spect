using System.Linq;
using DisqusFinderCore.Extensions;
using Xunit;


namespace DisqusFinderCoreTests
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