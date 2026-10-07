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
	requestTopic     = "media_convert_requests"
	resultTopic      = "media_converted"
	ticksTopic       = "ticks"
	maxDownloadBytes = 20 * 1024 * 1024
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
		http:      &http.Client{Timeout: 30 * time.Second},
		reader: kafka.NewReader(kafka.ReaderConfig{
			Brokers:        []string{servers},
			GroupID:        getenv("KAFKA_CONSUMER_GROUP_ID", "spect-media-converter"),
			Topic:          requestTopic,
			StartOffset:    kafka.FirstOffset,
			SessionTimeout: 45 * time.Second,
			// Offsets are committed manually after handling.
			CommitInterval: 0,
		}),
		writer: &kafka.Writer{
			Addr:                   kafka.TCP(servers),
			RequiredAcks:           kafka.RequireAll,
			AllowAutoTopicCreation: true,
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
			time.Sleep(time.Second)
			continue
		}
		w.handle(ctx, msg.Value)
		if err := w.reader.CommitMessages(context.WithoutCancel(ctx), msg); err != nil {
			// The message is re-consumed after a rebalance; conversion is idempotent.
			slog.Error("🚨 Kafka commit failed", "error", err)
		}
	}
}

func (w *ConversionWorker) handle(ctx context.Context, message []byte) {
	var request MediaConversionRequest
	if err := json.Unmarshal(message, &request); err != nil {
		slog.Error("⚠️ Media conversion request failed", "error", err)
		return
	}
	if len(request.MediaURLs) == 0 {
		return
	}

	converted := make([]ConvertedMedia, 0, len(request.MediaURLs))
	for _, url := range request.MediaURLs {
		slog.Info("🔄 Converting", "url", url)
		data, err := w.download(ctx, url)
		if err == nil {
			var media *ConvertedMedia
			if media, err = w.converter.Convert(url, data); err == nil {
				converted = append(converted, *media)
				slog.Info("✅ Converted", "url", url)
				continue
			}
		}
		if ctx.Err() != nil {
			return
		}
		slog.Error("🖼️ Failed to convert", "url", url, "error", err)
	}
	if len(converted) == 0 {
		return
	}

	publishCtx := context.WithoutCancel(ctx)
	result, err := json.Marshal(MediaConversionResult{Comment: request.Comment, Media: converted})
	if err == nil {
		err = w.writer.WriteMessages(publishCtx, kafka.Message{Topic: resultTopic, Value: result})
	}
	if err != nil {
		slog.Error("⚠️ Media conversion request failed", "error", err)
		return
	}
	slog.Info("📤 Published converted media", "count", len(converted), "topic", resultTopic)

	ticks := make([]kafka.Message, 0, len(converted))
	for _, media := range converted {
		tick, _ := json.Marshal(MediaTick{EventType: mediaEventType, MediaPath: media.Path, SourceURL: media.SourceURL})
		ticks = append(ticks, kafka.Message{Topic: ticksTopic, Value: tick})
	}
	if err := w.writer.WriteMessages(publishCtx, ticks...); err != nil {
		slog.Error("⚠️ Media conversion request failed", "error", err)
		return
	}
	slog.Info("📤 Published media ticks", "count", len(converted), "topic", ticksTopic)
}

func (w *ConversionWorker) download(ctx context.Context, url string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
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
