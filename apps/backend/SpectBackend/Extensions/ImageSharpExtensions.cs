using SixLabors.ImageSharp;

namespace SpectBackend.Extensions;

public static class ImageSharpExtensions
{
    public static bool IsAnimated(this Image image)
    {
        return image.Frames.Count > 1;
    }
}