using System;
using System.Security.Cryptography;

namespace SpectBackend.Extensions;

public static class ByteArrayExtensions
{
    private static readonly MD5 _md5 = MD5.Create();
    private static readonly SHA256 _sha256 = SHA256.Create();

    public static string CalculateMd5(this byte[] bytes)
    {
        var hash = _md5.ComputeHash(bytes);
        return BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant();
    }

    public static string CalculateSha256(this byte[] bytes)
    {
        var hash = _sha256.ComputeHash(bytes);
        return BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant();
    }
}