namespace SpectBackend.Extensions
{
    public static class NumericExtensions
    {
        public static int ValidateBetween(this int number, int lower, int upper)
        {
            if (number <= lower)
                return lower;
            if (number >= upper)
                return upper;
            return number;
        }
    }
}