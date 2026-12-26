'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Upload,
  Download,
  RotateCw,
  Sliders,
  Wand2,
  Loader2,
  Type,
  RefreshCcw,
} from 'lucide-react';

interface ImageStudioModalProps {
  initialImageDataUrl?: string | null;
  onClose: () => void;
  onUseCredit: () => boolean;
}

export default function ImageStudioModal({
  initialImageDataUrl = null,
  onClose,
  onUseCredit,
}: ImageStudioModalProps) {
  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(initialImageDataUrl);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiMode, setAiMode] = useState<'generate' | 'edit'>(
    initialImageDataUrl ? 'edit' : 'generate'
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [overlayText, setOverlayText] = useState('');
  const [overlayBadgeColor, setOverlayBadgeColor] = useState('#7C3AED');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!sourceDataUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 640;
      canvas.width = size;
      canvas.height = size;

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;

      const scale = Math.max(size / img.width, size / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      if (overlayText.trim()) {
        ctx.save();
        ctx.fillStyle = overlayBadgeColor;
        ctx.fillRect(0, size - 68, size, 68);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(overlayText.trim(), size / 2, size - 34);
        ctx.restore();
      }
    };
    img.src = sourceDataUrl;
  }, [sourceDataUrl, brightness, contrast, saturation, rotation, overlayText, overlayBadgeColor]);

  const resetAdjustments = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setRotation(0);
    setOverlayText('');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceDataUrl(reader.result);
        setAiMode('edit');
        resetAdjustments();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunAiImageEngine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    if (!onUseCredit()) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      let base64Only = '';
      let mime = 'image/png';

      if (aiMode === 'edit' && sourceDataUrl) {
        const parts = sourceDataUrl.split(',');
        mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
        base64Only = parts[1] || '';
      }

      const res = await fetch('/api/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: aiMode,
          prompt: aiPrompt,
          sourceImageBase64: base64Only,
          sourceMimeType: mime,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Image generation failed');

      setSourceDataUrl(`data:${data.mimeType};base64,${data.imageBase64}`);
      setAiMode('edit');
      resetAdjustments();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadEditedPng = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `AscendAI-Studio-${Date.now()}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const handleShareEditedImage = () => {
    if (!canvasRef.current) return;
    canvasRef.current.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `AscendAI-Visual-${Date.now()}.png`, { type: 'image/png' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            title: 'AscendAI Visual Asset',
            text: 'Created with AscendAI Studio',
            files: [file],
          });
          return;
        } catch {
          // Fallback to download
        }
      }
      handleDownloadEditedPng();
    }, 'image/png');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold sm:text-lg">AscendAI Image Creation &amp; Editing Studio</h2>
              <p className="text-xs text-zinc-400">Create visuals with AI, edit photos, share &amp; export PNGs</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-4 sm:p-6 lg:grid-cols-12">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 lg:col-span-6">
            {sourceDataUrl ? (
              <canvas
                ref={canvasRef}
                className="aspect-square w-full max-w-[360px] rounded-xl border border-zinc-700 object-contain shadow-xl"
              />
            ) : (
              <div className="flex aspect-square w-full max-w-[360px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 p-6 text-center">
                <Wand2 className="mb-3 h-10 w-10 text-cyan-400" />
                <p className="text-sm font-semibold text-zinc-200">No Image Loaded Yet</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Generate a brand-new image with AI on the right, or upload a photo to edit.
                </p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                <Upload className="h-3.5 w-3.5 text-cyan-400" />
                Upload Image
              </button>

              {sourceDataUrl && (
                <>
                  <button
                    type="button"
                    onClick={handleShareEditedImage}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/15 px-3 py-2 text-xs font-bold text-violet-200 hover:bg-violet-500/25"
                  >
                    Share
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadEditedPng}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-3.5 py-2 text-xs font-bold text-white shadow hover:opacity-95"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSourceDataUrl(null);
                      setAiMode('generate');
                      resetAdjustments();
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-5 lg:col-span-6">
            <form onSubmit={handleRunAiImageEngine} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
              <div className="mb-3 flex items-center justify-between">
  <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                  AI Image Engine
                </span>
                <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setAiMode('generate')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      aiMode === 'generate' ? 'bg-violet-600 text-white' : 'text-zinc-400'
                    }`}
                  >
                    Create New
                  </button>
                  <button
                    type="button"
                    disabled={!sourceDataUrl}
                    onClick={() => setAiMode('edit')}
                    className={`rounded-md px-2.5 py-1 font-semibold disabled:opacity-40 ${
                      aiMode === 'edit' ? 'bg-violet-600 text-white' : 'text-zinc-400'
                    }`}
                  >
                    AI Edit Current
                  </button>
                </div>
              </div>

              <textarea
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={
                  aiMode === 'edit'
                    ? 'Describe how AI should transform your image...'
                    : 'Describe a professional image or banner to create...'
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
              />

              {errorMsg && <p className="mt-2 text-xs text-rose-400">{errorMsg}</p>}

              <button
                type="submit"
                disabled={loading || !aiPrompt.trim()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-2.5 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-40"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                {aiMode === 'edit' ? 'Apply AI Image Edit' : 'Create Image with AI'}
              </button>
            </form>

            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-300">
                  <Sliders className="h-3.5 w-3.5 text-violet-400" />
                  Precision Image Adjustments
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    disabled={!sourceDataUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-300 hover:text-white disabled:opacity-40"
                  >
                    <RotateCw className="h-3 w-3" /> Rotate
                  </button>
                  <button
                    type="button"
                    onClick={resetAdjustments}
                    disabled={!sourceDataUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-300 hover:text-white disabled:opacity-40"
                  >
                    <RefreshCcw className="h-3 w-3" /> Reset
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-zinc-400">Brightness ({brightness}%)</span>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    value={brightness}
                    disabled={!sourceDataUrl}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-400">Contrast ({contrast}%)</span>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    value={contrast}
                    disabled={!sourceDataUrl}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-400">Saturation ({saturation}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={saturation}
                    disabled={!sourceDataUrl}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </label>
              </div>

              <div className="pt-1">
                <label className="mb-1 flex items-center gap-1.5 text-xs text-zinc-400">
                  <Type className="h-3.5 w-3.5 text-cyan-400" />
                  Banner / Text Overlay (Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    disabled={!sourceDataUrl}
                    value={overlayText}
                    onChange={(e) => setOverlayText(e.target.value)}
                    placeholder="e.g. #OPENTOWORK • SENIOR ENGINEER"
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-base text-white placeholder-zinc-600 focus:border-cyan-500 focus:outline-none sm:text-xs"
                  />
                  <input
                    type="color"
                    disabled={!sourceDataUrl}
                    value={overlayBadgeColor}
                    onChange={(e) => setOverlayBadgeColor(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-zinc-700 bg-zinc-950"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

 

 
