package main

import (
	"crypto/md5"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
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
			return nil, err
		}
	}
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

	full, animated, err := load(data)
	if err != nil {
		return nil, err
	}
	defer full.Close()
	thumb, _, err := load(data)
	if err != nil {
		return nil, err
	}
	defer thumb.Close()

	thumbMax := thumbnailSize
	fullQuality, fullMethod := 60, 6
	if animated {
		thumbMax = thumbnailSizeAnimated
		fullQuality = 45
	}
	if err := resize(thumb, thumbMax); err != nil {
		return nil, err
	}
	if err := resize(full, fullImageSize); err != nil {
		return nil, err
	}

	fullBytes, err := export(full, fullQuality, fullMethod)
	if err != nil {
		return nil, err
	}
	thumbBytes, err := export(thumb, 45, 0)
	if err != nil {
		return nil, err
	}

	sum := sha256.Sum256(data)
	sha := hex.EncodeToString(sum[:])
	folder := filepath.Join(sha[:3], sha[3:6], sha[6:9])
	relativePath := filepath.Join(folder, sha+"."+extension)

	for _, target := range []struct {
		root string
		data []byte
	}{{c.fullImagesDir, fullBytes}, {c.thumbnailsDir, thumbBytes}} {
		if err := os.MkdirAll(filepath.Join(target.root, folder), 0o755); err != nil {
			return nil, err
		}
		if err := os.WriteFile(filepath.Join(target.root, relativePath), target.data, 0o644); err != nil {
			return nil, err
		}
	}

	return &ConvertedMedia{
		SourceURL:  sourceURL,
		LegacyName: legacyName,
		Name:       sha + "." + extension,
		Path:       relativePath,
		Checksum:   sha,
		Size:       int64(len(fullBytes)),
		IsAnimated: animated,
		Extension:  extension,
	}, nil
}

// load decodes all frames; libvips composites animated frames into a single tall strip.
func load(data []byte) (*vips.ImageRef, bool, error) {
	params := vips.NewImportParams()
	params.NumPages.Set(-1)
	img, err := vips.LoadImageFromBuffer(data, params)
	if err != nil {
		return nil, false, err
	}
	return img, img.Pages() > 1, nil
}

func resize(img *vips.ImageRef, max int) error {
	width, height := img.Width(), img.PageHeight()
	if width <= max && height <= max {
		return nil
	}
	var scale float64
	if width > max {
		scale = float64(max) / float64(width)
	} else {
		scale = float64(max) / float64(height)
	}
	return img.Resize(scale, vips.KernelLanczos3)
}

func export(img *vips.ImageRef, quality, method int) ([]byte, error) {
	out, _, err := img.ExportWebp(&vips.WebpExportParams{
		Quality:         quality,
		ReductionEffort: method,
		StripMetadata:   true,
	})
	return out, err
}
