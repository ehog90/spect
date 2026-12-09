package main

import (
	"crypto/md5"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/davidbyttow/govips/v2/vips"
)

const (
	thumbnailSizeAnimated = 150
	thumbnailSize         = 200
	fullImageSize         = 1000
	extension             = "webp"
)

type ImageConverter struct {
	fullImagesDir string
	thumbnailsDir string
}

func NewImageConverter(mediaBaseDir string) (*ImageConverter, error) {
	c := &ImageConverter{
		fullImagesDir: filepath.Join(mediaBaseDir, "full-images"),
		thumbnailsDir: filepath.Join(mediaBaseDir, "thumbnails"),
	}
	for _, dir := range []string{c.fullImagesDir, c.thumbnailsDir} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, fmt.Errorf("create media directory %q: %w", dir, err)
		}
	}
	slog.Info("📁 Media directories ready", "fullImages", c.fullImagesDir, "thumbnails", c.thumbnailsDir)
	return c, nil
}

func (c *ImageConverter) Convert(sourceURL string, data []byte) (*ConvertedMedia, error) {
	format, ok := vips.ImageTypes[vips.DetermineImageType(data)]
	if !ok {
		return nil, fmt.Errorf("unsupported image format")
	}
	if format == "jpeg" {
		format = "jpg"
	}
	md5sum := md5.Sum(data)
	legacyName := hex.EncodeToString(md5sum[:]) + "." + format

	sum := sha256.Sum256(data)
	sha := hex.EncodeToString(sum[:])
	folder := filepath.Join(sha[:3], sha[3:6], sha[6:9])
	relativePath := filepath.Join(folder, sha+"."+extension)

	probe, animated, err := load(data)
	if err != nil {
		return nil, err
	}
	width, height := probe.Width(), probe.PageHeight()
	probe.Close()

	size, saved := c.savedSize(relativePath, legacyName)
	if saved {
		slog.Info("♻️ File already exists, skipping conversion", "url", sourceURL, "name", sha+"."+extension)
	} else {
		if size, err = c.encode(data, width, height, animated, relativePath); err != nil {
			return nil, err
		}
	}

	return &ConvertedMedia{
		SourceURL:  sourceURL,
		LegacyName: legacyName,
		Name:       sha + "." + extension,
		Path:       relativePath,
		Checksum:   sha,
		Size:       size,
		IsAnimated: animated,
		Extension:  extension,
	}, nil
}

// savedSize reports the full-size file size when the media is already saved in the
// current format. Media still present under its legacy name is in the old format and
// is not reused, so it gets converted and replaces the legacy files.
func (c *ImageConverter) savedSize(relativePath, legacyName string) (int64, bool) {
	if _, ok := fileSize(filepath.Join(c.fullImagesDir, legacyName)); ok {
		return 0, false
	}
	if _, ok := fileSize(filepath.Join(c.thumbnailsDir, relativePath)); !ok {
		return 0, false
	}
	return fileSize(filepath.Join(c.fullImagesDir, relativePath))
}

func fileSize(path string) (int64, bool) {
	info, err := os.Stat(path)
	if err != nil {
		if !errors.Is(err, fs.ErrNotExist) {
			slog.Warn("⚠️ Could not check saved media", "path", path, "error", err)
		}
		return 0, false
	}
	return info.Size(), true
}

// encode renders the full-size image and thumbnail, writes both under relativePath,
// and returns the size of the full-size file.
func (c *ImageConverter) encode(data []byte, width, height int, animated bool, relativePath string) (int64, error) {
	thumbMax := thumbnailSize
	fullQuality, fullMethod := 60, 6
	if animated {
		thumbMax = thumbnailSizeAnimated
		fullQuality = 45
	}
	full, err := render(data, width, height, fullImageSize)
	if err != nil {
		return 0, err
	}
	defer full.Close()
	thumb, err := render(data, width, height, thumbMax)
	if err != nil {
		return 0, err
	}
	defer thumb.Close()
	fullBytes, err := export(full, fullQuality, fullMethod)
	if err != nil {
		return 0, err
	}
	thumbBytes, err := export(thumb, 45, 0)
	if err != nil {
		return 0, err
	}

	for _, target := range []struct {
		kind string
		root string
		data []byte
	}{{"full-image", c.fullImagesDir, fullBytes}, {"thumbnail", c.thumbnailsDir, thumbBytes}} {
		path := filepath.Join(target.root, relativePath)
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			return 0, fmt.Errorf("create %s directory for %q: %w", target.kind, path, err)
		}
		if err := os.WriteFile(path, target.data, 0o644); err != nil {
			return 0, fmt.Errorf("write %s %q: %w", target.kind, path, err)
		}
	}
	slog.Info("💾 Saved media", "path", relativePath, "animated", animated,
		"fullBytes", len(fullBytes), "thumbnailBytes", len(thumbBytes))
	return int64(len(fullBytes)), nil
}

// load decodes all frames; libvips composites animated frames into a single tall strip.
func load(data []byte) (*vips.ImageRef, bool, error) {
	params := importParams(data)
	img, err := vips.LoadImageFromBuffer(data, params)
	if err != nil {
		return nil, false, err
	}
	return img, img.Pages() > 1, nil
}

// render loads all frames and downsizes them with the thumbnailer, which keeps
// the page height of animated images consistent. Like the original converter,
// only one side is constrained: the width if it exceeds max, otherwise the height.
func render(data []byte, width, height, max int) (*vips.ImageRef, error) {
	params := importParams(data)
	const unbounded = 10_000_000
	w, h := unbounded, unbounded
	switch {
	case width > max:
		w = max
	case height > max:
		h = max
	default:
		return vips.LoadImageFromBuffer(data, params)
	}
	return vips.LoadThumbnailFromBuffer(data, w, h, vips.InterestingNone, vips.SizeDown, params)
}

// importParams requests all frames only for formats whose loaders accept the
// "n" option; others (e.g. JPEG) fail with "no property named `n'".
func importParams(data []byte) *vips.ImportParams {
	params := vips.NewImportParams()
	switch vips.DetermineImageType(data) {
	case vips.ImageTypeGIF, vips.ImageTypeWEBP:
		params.NumPages.Set(-1)
	}
	return params
}

func export(img *vips.ImageRef, quality, method int) ([]byte, error) {
	out, _, err := img.ExportWebp(&vips.WebpExportParams{
		Quality:         quality,
		ReductionEffort: method,
		StripMetadata:   true,
	})
	return out, err
}
