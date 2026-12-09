using System.Security.Cryptography;
using ImageMagick;

namespace SpectMediaConverter;

public sealed class ImageConverter
{
    private const int ThumbnailSizeAnimated = 150;
    private const int ThumbnailSize = 200;
    private const int FullImageSize = 1000;
    private const string Extension = "webp";

    private readonly string _fullImagesDir;
    private readonly string _thumbnailsDir;

    public ImageConverter(string mediaBaseDir)
    {
        _fullImagesDir = Path.Combine(mediaBaseDir, "full-images");
        _thumbnailsDir = Path.Combine(mediaBaseDir, "thumbnails");
        Directory.CreateDirectory(_fullImagesDir);
        Directory.CreateDirectory(_thumbnailsDir);
    }

    public ConvertedMedia Convert(string sourceUrl, byte[] bytes)
    {
        var format = new MagickImageInfo(bytes).Format.ToString().ToLowerInvariant();
        var legacyName = $"{System.Convert.ToHexStringLower(MD5.HashData(bytes))}.{(format == "jpeg" ? "jpg" : format)}";

        using var fullImages = new MagickImageCollection(bytes);
        fullImages.Coalesce();
        var animated = fullImages.Count > 1;
        using var thumbnails = new MagickImageCollection();
        foreach (var image in fullImages)
        {
            thumbnails.Add(image.Clone());
        }

        Resize(thumbnails, animated ? ThumbnailSizeAnimated : ThumbnailSize);
        Resize(fullImages, FullImageSize);
        ConfigureWebp(fullImages, animated ? 45 : 60, 6, animated);
        ConfigureWebp(thumbnails, 45, 0, animated);

        var sha = System.Convert.ToHexStringLower(SHA256.HashData(bytes));
        var folder = Path.Join(sha[..3], sha[3..6], sha[6..9]);
        var relativePath = Path.Join(folder, $"{sha}.{Extension}");
        Directory.CreateDirectory(Path.Combine(_thumbnailsDir, folder));
        Directory.CreateDirectory(Path.Combine(_fullImagesDir, folder));

        var fullPath = Path.Combine(_fullImagesDir, relativePath);
        using (var fullStream = new FileStream(fullPath, FileMode.Create))
        {
            fullImages.Write(fullStream, MagickFormat.WebP);
        }

        using (var thumbStream = new FileStream(Path.Combine(_thumbnailsDir, relativePath), FileMode.Create))
        {
            thumbnails.Write(thumbStream, MagickFormat.WebP);
        }

        return new ConvertedMedia(sourceUrl, legacyName, $"{sha}.{Extension}", relativePath, sha,
            new FileInfo(fullPath).Length, animated, Extension);
    }

    private static void Resize(MagickImageCollection images, int max)
    {
        foreach (var image in images)
        {
            if (image.Width <= max && image.Height <= max)
            {
                continue;
            }

            if (image.Width > max)
            {
                image.Resize((uint)max, 0);
            }
            else
            {
                image.Resize(0, (uint)max);
            }
        }
    }

    private static void ConfigureWebp(MagickImageCollection images, int quality, int method, bool animated)
    {
        foreach (var image in images)
        {
            image.Quality = (uint)quality;
            image.Settings.SetDefine(MagickFormat.WebP, "method", method.ToString());
            if (animated)
            {
                image.Settings.SetDefine(MagickFormat.WebP, "filter-strength", "0");
            }
        }
    }
}
