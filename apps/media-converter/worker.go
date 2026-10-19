package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"sync/atomic"
	"time"

	"github.com/segmentio/kafka-go"
)

const (
	requestTopic      = "media_convert_requests"
	resultTopic       = "media_converted"
	errorTopic        = "spect-image-converter-errors"
	ticksTopic        = "ticks"
	maxDownloadBytes  = 20 * 1024 * 1024
	imageLoadTimeout  = 30 * time.Second
	convertTimeout    = 240 * time.Second
	publishTimeout    = 30 * time.Second
	commitTimeout     = 30 * time.Second
	maxHandleAttempts = 2
)

type HealthState struct{ ready atomic.Bool }

func (h *HealthState) IsReady() bool   { return h.ready.Load() }
func (h *HealthState) SetReady(v bool) { h.ready.Store(v) }

type ConversionWorker struct {
	converter *ImageConverter
	health    *HealthState
	http      *http.Client
	reader    *kafka.Reader
	writer    *kafka.Writer
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func NewConversionWorker(converter *ImageConverter, health *HealthState) *ConversionWorker {
	servers := getenv("KAFKA_BOOTSTRAP_SERVERS", "localhost:9094")
	return &ConversionWorker{
		converter: converter,
		health:    health,
		http:      &http.Client{Timeout: imageLoadTimeout},
		reader: kafka.NewReader(kafka.ReaderConfig{
			Brokers:           []string{servers},
			GroupID:           getenv("KAFKA_CONSUMER_GROUP_ID", "spect-media-converter"),
			Topic:             requestTopic,
			StartOffset:       kafka.FirstOffset,
			HeartbeatInterval: 3 * time.Second,
			SessionTimeout:    45 * time.Second,
			RebalanceTimeout:  60 * time.Second,
			JoinGroupBackoff:  5 * time.Second,
			// Offsets are committed manually after handling.
			CommitInterval: 0,
			ErrorLogger: kafka.LoggerFunc(func(msg string, args ...interface{}) {
				slog.Warn("⚠️ Kafka consumer group", "details", fmt.Sprintf(msg, args...))
			}),
		}),
		writer: &kafka.Writer{
			Addr:                   kafka.TCP(servers),
			RequiredAcks:           kafka.RequireAll,
			AllowAutoTopicCreation: true,
			MaxAttempts:            3,
			WriteTimeout:           10 * time.Second,
			ErrorLogger: kafka.LoggerFunc(func(msg string, args ...interface{}) {
				slog.Warn("⚠️ Kafka producer", "details", fmt.Sprintf(msg, args...))
			}),
		},
	}
}

func (w *ConversionWorker) Run(ctx context.Context) {
	w.health.SetReady(true)
	slog.Info("📡 Listening", "topic", requestTopic)
	defer func() {
		w.health.SetReady(false)
		if err := w.reader.Close(); err != nil {
			slog.Warn("⚠️ Kafka reader close failed", "error", err)
		}
		if err := w.writer.Close(); err != nil {
			slog.Warn("⚠️ Kafka producer shutdown failed", "error", err)
		} else {
			slog.Info("✅ Kafka producer flushed")
		}
	}()

	for ctx.Err() == nil {
		msg, err := w.reader.FetchMessage(ctx)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			slog.Error("🚨 Kafka consume failed", "error", err)
			if !sleepContext(ctx, time.Second) {
				return
			}
			continue
		}
		for attempt := 1; attempt <= maxHandleAttempts; attempt++ {
			if err = w.handle(ctx, msg.Value); err == nil {
				break
			}
			if ctx.Err() != nil {
				return
			}
			slog.Error("🚨 Media conversion handling failed", "attempt", attempt, "maxAttempts", maxHandleAttempts, "error", err)
			if attempt < maxHandleAttempts && !sleepContext(ctx, time.Second) {
				return
			}
		}
		if err != nil {
			slog.Error("🚨 Skipping media conversion request after retries", "error", err)
		}
		commitCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commitTimeout)
		err = w.reader.CommitMessages(commitCtx, msg)
		cancel()
		if err != nil {
			// The message is re-consumed after a rebalance; conversion is idempotent.
			slog.Error("🚨 Kafka commit failed", "error", err)
		}
	}
}

func sleepContext(ctx context.Context, d time.Duration) bool {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}

func (w *ConversionWorker) handle(ctx context.Context, message []byte) error {
	var request MediaConversionRequest
	if err := json.Unmarshal(message, &request); err != nil {
		slog.Error("⚠️ Media conversion request failed", "error", err)
		return nil
	}
	if len(request.MediaURLs) == 0 {
		return nil
	}

	converted := make([]ConvertedMedia, 0, len(request.MediaURLs))
	failures := make([]kafka.Message, 0)
	for _, url := range request.MediaURLs {
		slog.Info("🔄 Converting", "url", url)
		started := time.Now()
		data, err := w.download(ctx, url)
		if err == nil {
			var media *ConvertedMedia
			if media, err = w.convert(ctx, url, data); err == nil {
				converted = append(converted, *media)
				slog.Info("✅ Converted", "url", url, "duration", time.Since(started))
				continue
			}
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
		slog.Error("🖼️ Failed to convert", "url", url, "duration", time.Since(started), "error", err)
		failure, marshalErr := json.Marshal(MediaConversionError{
			Comment:   request.Comment,
			SourceURL: url,
			Error:     err.Error(),
		})
		if marshalErr != nil {
			return fmt.Errorf("marshal media conversion error for %q: %w", url, marshalErr)
		}
		failures = append(failures, kafka.Message{Topic: errorTopic, Value: failure})
	}

	publishCtx, cancelPublish := context.WithTimeout(context.WithoutCancel(ctx), publishTimeout)
	defer cancelPublish()
	if len(failures) > 0 {
		if err := w.writer.WriteMessages(publishCtx, failures...); err != nil {
			return fmt.Errorf("publish media conversion errors to %s: %w", errorTopic, err)
		}
		slog.Info("📤 Published media conversion errors", "count", len(failures), "topic", errorTopic)
	}
	if len(converted) == 0 {
		return nil
	}

	result, err := json.Marshal(MediaConversionResult{Comment: request.Comment, Media: converted})
	if err == nil {
		err = w.writer.WriteMessages(publishCtx, kafka.Message{Topic: resultTopic, Value: result})
	}
	if err != nil {
		return fmt.Errorf("publish converted media to %s: %w", resultTopic, err)
	}
	slog.Info("📤 Published converted media", "count", len(converted), "topic", resultTopic)

	ticks := make([]kafka.Message, 0, len(converted))
	for _, media := range converted {
		tick, err := json.Marshal(MediaTick{EventType: mediaEventType, MediaPath: media.Path, SourceURL: media.SourceURL})
		if err != nil {
			return fmt.Errorf("marshal media tick for %q: %w", media.SourceURL, err)
		}
		ticks = append(ticks, kafka.Message{Topic: ticksTopic, Value: tick})
	}
	if err := w.writer.WriteMessages(publishCtx, ticks...); err != nil {
		return fmt.Errorf("publish media ticks to %s: %w", ticksTopic, err)
	}
	slog.Info("📤 Published media ticks", "count", len(converted), "topic", ticksTopic)
	return nil
}

func (w *ConversionWorker) convert(ctx context.Context, url string, data []byte) (*ConvertedMedia, error) {
	type result struct {
		media *ConvertedMedia
		err   error
	}
	// govips calls cannot be cancelled, so the conversion runs in its own goroutine
	// and is abandoned on timeout. The buffered channel lets it exit once it finishes.
	done := make(chan result, 1)
	go func() {
		media, err := w.converter.Convert(url, data)
		done <- result{media, err}
	}()
	timer := time.NewTimer(convertTimeout)
	defer timer.Stop()
	select {
	case r := <-done:
		return r.media, r.err
	case <-timer.C:
		return nil, fmt.Errorf("conversion exceeded %s", convertTimeout)
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

func (w *ConversionWorker) download(ctx context.Context, url string) ([]byte, error) {
	loadCtx, cancel := context.WithTimeout(ctx, imageLoadTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(loadCtx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := w.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return nil, fmt.Errorf("unexpected status %s", resp.Status)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxDownloadBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxDownloadBytes {
		return nil, errors.New("response exceeds 20 MiB limit")
	}
	return data, nil
}
