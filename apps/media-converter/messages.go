package main

import "encoding/json"

const mediaEventType = "MEDIA"

// The comment is opaque to the converter and is echoed back unchanged.
type MediaConversionRequest struct {
	Comment   json.RawMessage `json:"comment"`
	MediaURLs []string        `json:"mediaUrls"`
}

type ConvertedMedia struct {
	SourceURL  string `json:"sourceUrl"`
	LegacyName string `json:"legacyName"`
	Name       string `json:"name"`
	Path       string `json:"path"`
	Checksum   string `json:"checksum"`
	Size       int64  `json:"size"`
	IsAnimated bool   `json:"isAnimated"`
	Extension  string `json:"extension"`
}

type MediaConversionResult struct {
	Comment json.RawMessage  `json:"comment"`
	Media   []ConvertedMedia `json:"media"`
}

type MediaConversionError struct {
	Comment   json.RawMessage `json:"comment"`
	SourceURL string          `json:"sourceUrl"`
	Error     string          `json:"error"`
}

// Kept in sync with SpectBackend's TickEvent wire format (camelCase).
type MediaTick struct {
	EventType     string  `json:"eventType"`
	MediaPath     string  `json:"mediaPath"`
	SourceURL     string  `json:"sourceUrl"`
	ThreadID      *string `json:"threadId"`
	CommentID     *string `json:"commentId"`
	VoteDirection *int    `json:"voteDirection"`
}
