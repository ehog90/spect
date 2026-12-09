using System.Linq;
using SpectBackend.Extensions;
using Xunit;

namespace SpectBackendTests
{
    public class EnumerableExtensionTests
    {
        [Fact]
        public void TestWithNormalValues()
        {
            var array = new[] {1, 1, 5, 479, 5, 1, 5, 3, 581, 5, 3, -14, 1, 1};
            var minMax = array.MinMax();
            Assert.Equal(minMax.Min,array.Min());
            Assert.Equal(minMax.Max,array.Max());
        }
        
        [Fact]
        public void TestWithEmpty()
        {
            var array = new int[] {};
            var minMax = array.MinMax();
            Assert.Null(minMax);
        }
        
        [Fact]
        public void TestWithOne()
        {
            var value = 420;
            var array = new[] {value};
            var minMax = array.MinMax();
            Assert.Equal(minMax.Min,value);
            Assert.Equal(minMax.Max,value);
        }
    }
}