import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Upload,
  Scan,
  AlertCircle,
  Loader2,
  Image as ImageIcon,
  RotateCcw,
} from 'lucide-react';
import { BoundingBox } from '../types/identra';
import { SAMPLE_TEST_IMAGES } from '../data/demoSeed';
import { fileToBase64, imageUrlToBase64 } from '../services/visionApi';

export interface OverlayBox {
  id: string;
  box: BoundingBox;
  label: string;
  sublabel?: string;
  tone: 'cyan' | 'blue' | 'emerald' | 'amber' | 'rose';
}

interface VisionViewportProps {
  title: string;
  subtitle?: string;
  actionLabel: string;
  isAnalyzing: boolean;
  overlays: OverlayBox[];
  error: string | null;
  onClearError: () => void;
  onAnalyzeFrame: (imageBase64: string, mimeType: string, previewUrl: string) => Promise<void>;
  onResetResults?: () => void;
}

const TONE_CLASSES: Record<OverlayBox['tone'], { border: string; bg: string; text: string }> = {
  cyan: {
    border: 'border-[#16A6A1]',
    bg: 'bg-[#16A6A1]',
    text: 'text-white',
  },
  blue: {
    border: 'border-[#142B49]',
    bg: 'bg-[#142B49]',
    text: 'text-white',
  },
  emerald: {
    border: 'border-emerald-600',
    bg: 'bg-emerald-600',
    text: 'text-white',
  },
  amber: {
    border: 'border-amber-500',
    bg: 'bg-amber-600',
    text: 'text-white',
  },
  rose: {
    border: 'border-rose-600',
    bg: 'bg-rose-600',
    text: 'text-white',
  },
};

export const VisionViewport: React.FC<VisionViewportProps> = ({
  title,
  subtitle,
  actionLabel,
  isAnalyzing,
  overlays,
  error,
  onClearError,
  onAnalyzeFrame,
  onResetResults,
}) => {
  const [inputMode, setInputMode] = useState<'upload' | 'camera'>('upload');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [currentBase64, setCurrentBase64] = useState<string | null>(null);
  const [currentMime, setCurrentMime] = useState<string>('image/jpeg');
  const [sourceLabel, setSourceLabel] = useState<string>(subtitle || 'No frame loaded');

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraStarting, setCameraStarting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleStartCamera = async () => {
    setCameraError(null);
    onClearError();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera API is unavailable in this browser context. Use Image Upload or Sample Test Frames instead.'
      );
      return;
    }
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setInputMode('camera');
      setPreviewUrl(null);
      setCurrentBase64(null);
      setSourceLabel('Live Camera Feed Ready');
      onResetResults?.();

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera permission denied.';
      setCameraError(`Unable to access camera: ${msg}`);
    } finally {
      setCameraStarting(false);
    }
  };

  const handleModeSwitch = (mode: 'upload' | 'camera') => {
    onClearError();
    setCameraError(null);
    if (mode === 'upload') {
      stopCamera();
      setInputMode('upload');
    } else {
      setInputMode('camera');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onClearError();
    setCameraError(null);
    stopCamera();
    setInputMode('upload');

    try {
      const { base64, mimeType } = await fileToBase64(file);
      setPreviewUrl(base64);
      setCurrentBase64(base64);
      setCurrentMime(mimeType);
      setSourceLabel(`Uploaded: ${file.name}`);
      onResetResults?.();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Could not read selected file.');
    }
  };

  const handleSelectSample = async (url: string, label: string) => {
    onClearError();
    setCameraError(null);
    stopCamera();
    setInputMode('upload');

    try {
      const { base64, mimeType } = await imageUrlToBase64(url);
      setPreviewUrl(url);
      setCurrentBase64(base64);
      setCurrentMime(mimeType);
      setSourceLabel(`Test Frame: ${label}`);
      onResetResults?.();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Could not load sample test image.');
    }
  };

  const handleCaptureAndAnalyze = async () => {
    onClearError();
    setCameraError(null);

    if (inputMode === 'camera') {
      if (!videoRef.current || !cameraActive) {
        setCameraError('Start the camera first before capturing a frame.');
        return;
      }
      const video = videoRef.current;
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setCameraError('Could not initialize capture canvas.');
        return;
      }
      ctx.drawImage(video, 0, 0, width, height);
      const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setPreviewUrl(capturedDataUrl);
      setCurrentBase64(capturedDataUrl);
      setCurrentMime('image/jpeg');
      setSourceLabel(`Captured Camera Frame (${new Date().toLocaleTimeString()})`);
      await onAnalyzeFrame(capturedDataUrl, 'image/jpeg', capturedDataUrl);
      return;
    }

    if (!currentBase64 || !previewUrl) {
      setCameraError('Upload an image or select a sample test frame first.');
      return;
    }

    await onAnalyzeFrame(currentBase64, currentMime, previewUrl);
  };

  const handleClear = () => {
    stopCamera();
    setPreviewUrl(null);
    setCurrentBase64(null);
    setSourceLabel(subtitle || 'No frame loaded');
    setCameraError(null);
    onClearError();
    onResetResults?.();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const activeError = error || cameraError;

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-[#E2E8F0]">
        <div>
          <h2 className="text-sm font-semibold text-[#142B49] font-display">{title}</h2>
          <p className="text-xs text-[#64748B] mt-0.5">{sourceLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg">
            <button
              type="button"
              onClick={() => handleModeSwitch('upload')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inputMode === 'upload'
                  ? 'bg-white text-[#142B49] shadow-xs font-semibold'
                  : 'text-[#5A6B7F] hover:text-[#263445]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Image Input
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('camera')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inputMode === 'camera'
                  ? 'bg-white text-[#142B49] shadow-xs font-semibold'
                  : 'text-[#5A6B7F] hover:text-[#263445]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Live Webcam
            </button>
          </div>

          {inputMode === 'upload' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#263445] bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#142B49]" />
                Upload Image
              </button>
            </>
          )}

          {inputMode === 'camera' && !cameraActive && (
            <button
              type="button"
              onClick={handleStartCamera}
              disabled={cameraStarting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#142B49] hover:bg-[#1E3B63] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {cameraStarting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              Start Camera
            </button>
          )}

          {inputMode === 'camera' && cameraActive && (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CameraOff className="w-3.5 h-3.5" />
              Stop Camera
            </button>
          )}

          <button
            type="button"
            onClick={handleCaptureAndAnalyze}
            disabled={
              isAnalyzing ||
              (inputMode === 'upload' && !currentBase64) ||
              (inputMode === 'camera' && !cameraActive)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Scan className="w-3.5 h-3.5" />
                {inputMode === 'camera' ? `Capture & ${actionLabel}` : actionLabel}
              </>
            )}
          </button>

          {(previewUrl || cameraActive) && (
            <button
              type="button"
              onClick={handleClear}
              title="Reset viewport"
              className="inline-flex items-center justify-center p-2 text-[#64748B] hover:text-[#263445] bg-white hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Viewport */}
      <div className="p-5">
        {activeError && (
          <div className="mb-4 flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{activeError}</span>
          </div>
        )}

        <div className="relative w-full aspect-[16/10] bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg overflow-hidden flex items-center justify-center">
          {inputMode === 'camera' && cameraActive && !previewUrl && (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain bg-[#0F172A]"
            />
          )}

          {previewUrl && (
            <div className="relative inline-flex max-w-full max-h-full items-center justify-center">
              <img
                src={previewUrl}
                alt="Vision analysis target frame"
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[450px] object-contain block select-none"
              />
              {overlays.map((overlay) => {
                const top = Math.max(0, Math.min(100, overlay.box.ymin / 10));
                const left = Math.max(0, Math.min(100, overlay.box.xmin / 10));
                const height = Math.max(
                  2,
                  Math.min(100 - top, (overlay.box.ymax - overlay.box.ymin) / 10)
                );
                const width = Math.max(
                  2,
                  Math.min(100 - left, (overlay.box.xmax - overlay.box.xmin) / 10)
                );
                const tone = TONE_CLASSES[overlay.tone];

                return (
                  <div
                    key={overlay.id}
                    style={{
                      top: `${top}%`,
                      left: `${left}%`,
                      width: `${width}%`,
                      height: `${height}%`,
                    }}
                    className={`absolute border-2 ${tone.border} pointer-events-none`}
                  >
                    <div
                      className={`absolute -top-6 left-0 px-2 py-0.5 text-[11px] font-mono font-medium whitespace-nowrap ${tone.bg} ${tone.text} rounded-sm shadow-sm`}
                    >
                      {overlay.label}
                      {overlay.sublabel ? ` · ${overlay.sublabel}` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!previewUrl && !(inputMode === 'camera' && cameraActive) && (
            <div className="text-center px-6 max-w-md">
              <div className="w-12 h-12 rounded-xl bg-[#EAF4FF] border border-[#C7E0FA] flex items-center justify-center mx-auto mb-3 text-[#142B49]">
                {inputMode === 'camera' ? (
                  <Camera className="w-5 h-5" />
                ) : (
                  <ImageIcon className="w-5 h-5" />
                )}
              </div>
              <p className="text-sm font-semibold text-[#142B49]">
                {inputMode === 'camera'
                  ? 'Camera permission is requested only when started'
                  : 'Upload an image or select a sample test frame'}
              </p>
              <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                {inputMode === 'camera'
                  ? 'Click Start Camera to activate your device camera, then capture a frame for real Vision API analysis. No synthetic bounding boxes are generated.'
                  : 'Frames are processed directly via the IDENTRA backend only when you trigger analysis.'}
              </p>
            </div>
          )}

          {isAnalyzing && (
            <div className="absolute inset-0 bg-white/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5 z-10">
              <Loader2 className="w-7 h-7 text-[#16A6A1] animate-spin" />
              <span className="text-xs font-semibold text-[#142B49]">
                Executing real-time vision pipeline...
              </span>
            </div>
          )}
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold text-[#263445]">
              Sample Verification & Screening Frames
            </span>
            <span className="text-xs text-[#64748B]">
              Select a frame to test real API analysis
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {SAMPLE_TEST_IMAGES.map((sample) => {
              const isSelected = previewUrl === sample.url;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleSelectSample(sample.url, sample.title)}
                  className={`group text-left rounded-lg overflow-hidden border transition-all cursor-pointer bg-white ${
                    isSelected
                      ? 'border-[#16A6A1] ring-2 ring-[#16A6A1]/20'
                      : 'border-[#E2E8F0] hover:border-[#94A3B8] hover:shadow-xs'
                  }`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#F1F5F9]">
                    <img
                      src={sample.url}
                      alt={sample.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    />
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-semibold text-[#263445] truncate">
                      {sample.title}
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate mt-0.5 capitalize">
                      {sample.environment}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
