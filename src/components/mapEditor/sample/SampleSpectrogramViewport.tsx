import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Play, RefreshCw, Square, Upload } from 'lucide-react';
import type { MapAudioSample, MapAudioSampleSynthParams } from '../../../game/constants';
import type { SpectrogramData } from './audioEngine';

export type AudioInputSourceKind = 'mic' | 'system' | 'device';

export interface AudioInputDeviceOption {
  deviceId: string;
  label: string;
}

interface SampleSpectrogramViewportProps {
  sample: MapAudioSample | null;
  synth: MapAudioSampleSynthParams;
  spectrogram: SpectrogramData | null;
  activeBuffer: AudioBuffer | null;
  isPlaying: boolean;
  loopPreview: boolean;
  playbackProgress: number; // 0..1
  isRecording: boolean;
  recordingSeconds: number;
  liveInputLevel: number; // 0..1
  liveFftBins: Uint8Array | null;
  isBaking: boolean;
  inputSourceKind: AudioInputSourceKind;
  selectedDeviceId: string;
  audioDevices: AudioInputDeviceOption[];
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onSelectInputSource: (kind: AudioInputSourceKind, deviceId?: string) => void;
  onRefreshDevices: () => void;
  onTriggerImportAudioFile: () => void;
  onUpdateTrim: (trimStart: number, trimEnd: number) => void;
  onHoverSpectrogram: (info: { timeSec: number; freqHz: number; db: number } | null) => void;
}

function colorForMagnitude(norm: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, norm));
  if (v < 0.2) {
    const t = v / 0.2;
    return [
      Math.round(19 + t * 38),
      Math.round(14 + t * 14),
      Math.round(23 + t * 55),
    ];
  }
  if (v < 0.45) {
    const t = (v - 0.2) / 0.25;
    return [
      Math.round(57 + t * 115),
      Math.round(28 + t * 24),
      Math.round(78 - t * 38),
    ];
  }
  if (v < 0.72) {
    const t = (v - 0.45) / 0.27;
    return [
      Math.round(172 + t * 68),
      Math.round(52 + t * 105),
      Math.round(40 - t * 22),
    ];
  }
  const t = (v - 0.72) / 0.28;
  return [
    Math.round(240 + t * 15),
    Math.round(157 + t * 88),
    Math.round(18 + t * 201),
  ];
}

export const SampleSpectrogramViewport: React.FC<SampleSpectrogramViewportProps> = ({
  sample,
  synth,
  spectrogram,
  activeBuffer,
  isPlaying,
  loopPreview,
  playbackProgress,
  isRecording,
  recordingSeconds,
  liveInputLevel,
  liveFftBins,
  isBaking,
  inputSourceKind,
  selectedDeviceId,
  audioDevices,
  onTogglePlay,
  onToggleLoop,
  onStartRecording,
  onStopRecording,
  onSelectInputSource,
  onRefreshDevices,
  onTriggerImportAudioFile,
  onUpdateTrim,
  onHoverSpectrogram,
}) => {
  const [freqScale, setFreqScale] = useState<'log' | 'linear'>('log');
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    timeSec: number;
    freqHz: number;
    db: number;
  } | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const specCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveHistoryRef = useRef<Uint8Array[]>([]);
  const trimDragRef = useRef<'start' | 'end' | null>(null);

  // Append live microphone/custom stream FFT column while recording
  useEffect(() => {
    if (!isRecording) {
      liveHistoryRef.current = [];
      return;
    }
    if (liveFftBins && liveFftBins.length > 0) {
      liveHistoryRef.current.push(new Uint8Array(liveFftBins));
      if (liveHistoryRef.current.length > 180) {
        liveHistoryRef.current.shift();
      }
    }
  }, [isRecording, liveFftBins]);

  // Render Waveform + Trim + Envelope canvas
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 640));
    const h = Math.max(64, Math.round(rect.height || 84));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#130e17';
    ctx.fillRect(0, 0, w, h);

    // Center zero line
    const midY = h / 2;
    ctx.strokeStyle = '#2d2236';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    if (spectrogram && spectrogram.cols > 0) {
      const cols = spectrogram.cols;
      const barW = w / cols;
      ctx.fillStyle = sample?.source === 'recorded' ? '#7dd3fc' : '#e6b85f';
      for (let c = 0; c < cols; c++) {
        const minV = spectrogram.waveformMin[c];
        const maxV = spectrogram.waveformMax[c];
        const yTop = midY - maxV * (midY - 6);
        const yBot = midY - minV * (midY - 6);
        const barH = Math.max(1.5, yBot - yTop);
        ctx.fillRect(c * barW, yTop, Math.max(1, barW - 0.3), barH);
      }
    } else if (isRecording && liveHistoryRef.current.length > 0) {
      const hist = liveHistoryRef.current;
      const step = w / Math.max(1, hist.length);
      ctx.fillStyle = '#f87171';
      for (let i = 0; i < hist.length; i++) {
        let peak = 0;
        const bins = hist[i];
        for (let b = 0; b < bins.length; b++) {
          if (bins[b] > peak) peak = bins[b];
        }
        const amp = (peak / 255) * (midY - 6);
        ctx.fillRect(i * step, midY - amp, Math.max(1, step - 0.5), Math.max(2, amp * 2));
      }
    }

    // ADSR Envelope visual curve for synth samples
    if (sample?.source === 'synth' && !isRecording) {
      const dur = Math.max(0.08, synth.duration);
      const aX = Math.min(w * 0.7, (synth.attack / dur) * w);
      const dX = Math.min(w * 0.85, aX + (synth.decay / dur) * w);
      const rStart = Math.max(dX, w - (synth.release / dur) * w);
      const susY = h - 6 - synth.sustain * (h - 14);
      ctx.strokeStyle = 'rgba(134, 239, 172, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, h - 6);
      ctx.lineTo(aX, 8);
      ctx.lineTo(dX, susY);
      ctx.lineTo(rStart, susY);
      ctx.lineTo(w, h - 6);
      ctx.stroke();
    }

    // Trim region overlays
    const trimX1 = Math.round((synth.trimStart || 0) * w);
    const trimX2 = Math.round((synth.trimEnd ?? 1) * w);
    if (trimX1 > 0) {
      ctx.fillStyle = 'rgba(10, 7, 14, 0.68)';
      ctx.fillRect(0, 0, trimX1, h);
    }
    if (trimX2 < w) {
      ctx.fillStyle = 'rgba(10, 7, 14, 0.68)';
      ctx.fillRect(trimX2, 0, w - trimX2, h);
    }
    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(trimX1, 0);
    ctx.lineTo(trimX1, h);
    ctx.moveTo(trimX2, 0);
    ctx.lineTo(trimX2, h);
    ctx.stroke();

    // Playhead
    if (isPlaying && playbackProgress >= 0 && playbackProgress <= 1) {
      const px = Math.round(playbackProgress * w);
      ctx.strokeStyle = '#fff5db';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
  }, [spectrogram, synth, sample?.source, isPlaying, playbackProgress, isRecording, liveFftBins]);

  const nyquist = useMemo(
    () => (activeBuffer ? activeBuffer.sampleRate / 2 : 22050),
    [activeBuffer]
  );

  // Render Time-Frequency Spectrogram canvas
  useEffect(() => {
    const canvas = specCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 640));
    const h = Math.max(150, Math.round(rect.height || 280));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const padL = 44;
    const padB = 22;
    const plotW = Math.max(40, w - padL - 8);
    const plotH = Math.max(40, h - padB - 8);

    ctx.fillStyle = '#130e17';
    ctx.fillRect(0, 0, w, h);

    const img = ctx.createImageData(plotW, plotH);
    const data = img.data;

    if (isRecording && liveHistoryRef.current.length > 0) {
      const hist = liveHistoryRef.current;
      const cols = hist.length;
      const bins = hist[0].length;
      for (let px = 0; px < plotW; px++) {
        const colIdx = Math.min(cols - 1, Math.floor((px / plotW) * cols));
        const colBins = hist[colIdx];
        for (let py = 0; py < plotH; py++) {
          const normY = 1 - py / Math.max(1, plotH - 1);
          const freqNorm =
            freqScale === 'log' ? Math.pow(20 / nyquist, 1 - normY) : normY;
          const binIdx = Math.max(
            0,
            Math.min(bins - 1, Math.floor(freqNorm * (bins - 1)))
          );
          const mag = (colBins[binIdx] ?? 0) / 255;
          const [r, g, b] = colorForMagnitude(mag);
          const idx = (py * plotW + px) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, padL, 8);
    } else if (spectrogram && spectrogram.cols > 0) {
      const { cols, bins, magnitudes } = spectrogram;
      for (let px = 0; px < plotW; px++) {
        const cFloat = (px / Math.max(1, plotW - 1)) * (cols - 1);
        const c0 = Math.floor(cFloat);
        const c1 = Math.min(cols - 1, c0 + 1);
        const cFrac = cFloat - c0;
        for (let py = 0; py < plotH; py++) {
          const normY = 1 - py / Math.max(1, plotH - 1);
          const freqNorm =
            freqScale === 'log' ? Math.pow(20 / nyquist, 1 - normY) : normY;
          const bFloat = Math.max(0, Math.min(bins - 1, freqNorm * (bins - 1)));
          const b0 = Math.floor(bFloat);
          const b1 = Math.min(bins - 1, b0 + 1);
          const bFrac = bFloat - b0;
          const m00 = magnitudes[c0 * bins + b0];
          const m10 = magnitudes[c1 * bins + b0];
          const m01 = magnitudes[c0 * bins + b1];
          const m11 = magnitudes[c1 * bins + b1];
          const m0 = m00 + (m10 - m00) * cFrac;
          const m1 = m01 + (m11 - m01) * cFrac;
          const mag = m0 + (m1 - m0) * bFrac;
          const [r, g, b] = colorForMagnitude(mag);
          const idx = (py * plotW + px) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, padL, 8);
    }

    // Frequency grid & labels
    const ticks = freqScale === 'log' ? [100, 300, 1000, 3000, 8000, 16000] : [2000, 6000, 10000, 14000, 18000];
    ctx.font = '10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const freq of ticks) {
      if (freq > nyquist) continue;
      const normY =
        freqScale === 'log'
          ? 1 - Math.log(freq / nyquist) / Math.log(20 / nyquist)
          : freq / nyquist;
      const py = 8 + (1 - Math.max(0, Math.min(1, normY))) * plotH;
      ctx.strokeStyle = 'rgba(255, 233, 179, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
      ctx.fillStyle = '#b7ab9a';
      const label = freq >= 1000 ? `${(freq / 1000).toFixed(freq % 1000 === 0 ? 0 : 1)}k` : `${freq}`;
      ctx.fillText(label, padL - 5, py);
    }

    // Biquad Filter cutoff reference dashed line
    const cutoff = Math.max(20, Math.min(nyquist, synth.filterFreq || 3400));
    const cutoffNormY =
      freqScale === 'log'
        ? 1 - Math.log(cutoff / nyquist) / Math.log(20 / nyquist)
        : cutoff / nyquist;
    const cutoffY = 8 + (1 - Math.max(0, Math.min(1, cutoffNormY))) * plotH;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, cutoffY);
    ctx.lineTo(padL + plotW, cutoffY);
    ctx.stroke();
    ctx.restore();

    // Time axis labels
    const dur = spectrogram?.duration ?? activeBuffer?.duration ?? synth.duration ?? 0.5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#b7ab9a';
    for (let i = 0; i <= 4; i++) {
      const frac = i / 4;
      const px = padL + frac * plotW;
      ctx.strokeStyle = 'rgba(255, 233, 179, 0.12)';
      ctx.beginPath();
      ctx.moveTo(px, 8);
      ctx.lineTo(px, 8 + plotH);
      ctx.stroke();
      ctx.fillText(`${(frac * dur).toFixed(2)}s`, px, 8 + plotH + 5);
    }

    // Plot border
    ctx.strokeStyle = '#4d3c2b';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, 8, plotW, plotH);

    // Playhead cursor on spectrogram
    if (isPlaying && playbackProgress >= 0 && playbackProgress <= 1) {
      const px = padL + playbackProgress * plotW;
      ctx.strokeStyle = '#fff5db';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(px, 8);
      ctx.lineTo(px, 8 + plotH);
      ctx.stroke();
    }

    // Hover crosshair
    if (hoverInfo) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverInfo.x, 8);
      ctx.lineTo(hoverInfo.x, 8 + plotH);
      ctx.moveTo(padL, hoverInfo.y);
      ctx.lineTo(padL + plotW, hoverInfo.y);
      ctx.stroke();
    }
  }, [
    spectrogram,
    activeBuffer,
    freqScale,
    nyquist,
    synth.filterFreq,
    synth.duration,
    isPlaying,
    playbackProgress,
    isRecording,
    liveFftBins,
    hoverInfo,
  ]);

  const handleWaveformPointer = (clientX: number, isDown: boolean) => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    if (isDown) {
      const distStart = Math.abs(frac - (synth.trimStart ?? 0));
      const distEnd = Math.abs(frac - (synth.trimEnd ?? 1));
      trimDragRef.current = distStart <= distEnd ? 'start' : 'end';
    }
    if (!trimDragRef.current) return;
    if (trimDragRef.current === 'start') {
      onUpdateTrim(Math.min(frac, (synth.trimEnd ?? 1) - 0.04), synth.trimEnd ?? 1);
    } else {
      onUpdateTrim(synth.trimStart ?? 0, Math.max(frac, (synth.trimStart ?? 0) + 0.04));
    }
  };

  const handleSpectrogramMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = specCanvasRef.current;
    if (!canvas || !spectrogram) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const padL = 44;
    const padB = 22;
    const plotW = Math.max(40, rect.width - padL - 8);
    const plotH = Math.max(40, rect.height - padB - 8);
    if (x < padL || x > padL + plotW || y < 8 || y > 8 + plotH) {
      setHoverInfo(null);
      onHoverSpectrogram(null);
      return;
    }
    const normX = (x - padL) / plotW;
    const normY = 1 - (y - 8) / plotH;
    const freqNorm =
      freqScale === 'log' ? Math.pow(20 / nyquist, 1 - normY) : normY;
    const freqHz = Math.round(freqNorm * nyquist);
    const timeSec = normX * spectrogram.duration;
    const col = Math.min(spectrogram.cols - 1, Math.floor(normX * (spectrogram.cols - 1)));
    const bin = Math.min(
      spectrogram.bins - 1,
      Math.max(0, Math.floor(freqNorm * (spectrogram.bins - 1)))
    );
    const mag = spectrogram.magnitudes[col * spectrogram.bins + bin] ?? 0;
    const db = Math.round(mag * 72 - 72);
    const next = { x, y, timeSec, freqHz, db };
    setHoverInfo(next);
    onHoverSpectrogram({ timeSec, freqHz, db });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#130e17] overflow-hidden select-none">
      {/* Transport & Input Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-[#1a1320] border-b border-[#4d3c2b] shrink-0 text-[9px] text-[#d4c3a2]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!sample || isRecording}
            onClick={onTogglePlay}
            className="rpg-btn rpg-btn-gold px-2.5 py-1 inline-flex items-center gap-1 disabled:opacity-45"
            title={isPlaying ? 'Stop playback' : 'Play active audio sample'}
          >
            {isPlaying ? <Square size={10} /> : <Play size={10} />}
            <span>{isPlaying ? 'Stop' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            aria-pressed={loopPreview}
            className={`rpg-btn px-2 py-1 ${loopPreview ? 'rpg-btn-active' : ''}`}
            title="Loop preview playback"
          >
            Loop
          </button>

          <div className="w-px h-4 bg-[#3b2d22] mx-0.5" />

          <select
            value={inputSourceKind === 'device' ? `device:${selectedDeviceId}` : inputSourceKind}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'mic' || val === 'system') {
                onSelectInputSource(val);
              } else if (val.startsWith('device:')) {
                onSelectInputSource('device', val.slice('device:'.length));
              }
            }}
            aria-label="Audio recording input source"
            className="rpg-well px-1.5 py-1 text-[8px] max-w-[175px]"
          >
            <option value="mic">Microphone (Default)</option>
            <option value="system">System / Tab Audio</option>
            {audioDevices.map((dev) => (
              <option key={dev.deviceId} value={`device:${dev.deviceId}`}>
                {dev.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onRefreshDevices}
            title="Detect available audio input devices"
            aria-label="Detect audio inputs"
            className="rpg-btn p-1"
          >
            <RefreshCw size={10} />
          </button>

          <button
            type="button"
            onClick={isRecording ? onStopRecording : onStartRecording}
            disabled={isBaking}
            className={`rpg-btn px-2.5 py-1 inline-flex items-center gap-1 ${
              isRecording ? 'rpg-btn-active text-[#fca5a5]' : 'text-[#fca5a5]'
            }`}
            title={isRecording ? 'Stop recording & encode WebM' : 'Record audio to WebM'}
          >
            {isRecording ? <Square size={10} /> : <Mic size={10} />}
            <span>{isRecording ? `Stop ${recordingSeconds.toFixed(1)}s` : 'Record'}</span>
          </button>

          <button
            type="button"
            onClick={onTriggerImportAudioFile}
            title="Import custom audio file (.wav, .mp3, .ogg, .webm)"
            className="rpg-btn px-2 py-1 inline-flex items-center gap-1"
          >
            <Upload size={10} />
            <span>Custom Input File</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRecording && (
            <div className="flex items-center gap-1.5">
              <span className="text-[8px] text-[#fca5a5]">IN</span>
              <div className="w-16 h-2 rpg-well overflow-hidden p-0">
                <div
                  className="h-full bg-[#ef4444] transition-all duration-75"
                  style={{ width: `${Math.round(Math.min(1, liveInputLevel) * 100)}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setFreqScale('log')}
              aria-pressed={freqScale === 'log'}
              className={`rpg-btn px-1.5 py-0.5 text-[8px] ${
                freqScale === 'log' ? 'rpg-btn-active' : ''
              }`}
            >
              Log
            </button>
            <button
              type="button"
              onClick={() => setFreqScale('linear')}
              aria-pressed={freqScale === 'linear'}
              className={`rpg-btn px-1.5 py-0.5 text-[8px] ${
                freqScale === 'linear' ? 'rpg-btn-active' : ''
              }`}
            >
              Lin
            </button>
          </div>
        </div>
      </div>

      {/* Waveform + Trim & ADSR Envelope Overview */}
      <div className="px-2.5 pt-2 pb-1 bg-[#16101b] border-b border-[#3b2d22] shrink-0">
        <div className="flex items-center justify-between text-[8px] text-[#b7ab9a] mb-1">
          <span>
            WAVEFORM · Drag green handles to adjust trim ({Math.round(synth.trimStart * 100)}%–
            {Math.round(synth.trimEnd * 100)}%)
          </span>
          <span className="font-rpg-num text-[#ffe9b3]">
            {activeBuffer ? `${activeBuffer.duration.toFixed(2)}s · ${activeBuffer.sampleRate}Hz` : 'Ready'}
          </span>
        </div>
        <canvas
          ref={waveformCanvasRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handleWaveformPointer(e.clientX, true);
          }}
          onPointerMove={(e) => {
            if (trimDragRef.current) handleWaveformPointer(e.clientX, false);
          }}
          onPointerUp={(e) => {
            trimDragRef.current = null;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          onPointerCancel={(e) => {
            trimDragRef.current = null;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          className="w-full h-16 sm:h-20 block border border-[#3b2d22] cursor-ew-resize touch-none"
        />
      </div>

      {/* Main Audio Spectrogram Canvas */}
      <div className="flex-1 min-h-0 flex flex-col p-2.5 overflow-hidden">
        <div className="flex items-center justify-between text-[8px] text-[#b7ab9a] mb-1 shrink-0">
          <span>
            AUDIO SPECTROGRAM ({freqScale === 'log' ? 'Logarithmic' : 'Linear'} Hz · Dashed blue = filter cutoff)
          </span>
          <span className="font-rpg-num text-[#fde68a]">
            {hoverInfo
              ? `${hoverInfo.timeSec.toFixed(2)}s · ${hoverInfo.freqHz} Hz · ${hoverInfo.db} dB`
              : isRecording
                ? 'Live Microphone FFT'
                : sample
                  ? sample.name
                  : 'No sample'}
          </span>
        </div>
        <div className="relative flex-1 min-h-[160px] w-full">
          <canvas
            ref={specCanvasRef}
            onPointerDown={handleSpectrogramMove}
            onPointerMove={handleSpectrogramMove}
            onPointerLeave={() => {
              setHoverInfo(null);
              onHoverSpectrogram(null);
            }}
            className="w-full h-full block touch-none"
          />
          {!sample && !isRecording && (
            <div
              data-dark-surface="true"
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#130e17]/80 text-center p-4"
            >
              <p className="text-[11px] text-[#ffe9b3] m-0">
                Create a Synth patch or record Microphone / Custom Audio to inspect its spectrogram.
              </p>
              <button
                type="button"
                onClick={onStartRecording}
                className="rpg-btn rpg-btn-gold px-3 py-1.5 text-[10px]"
              >
                Record Audio Sample
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
