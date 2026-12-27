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
  RefreshCw,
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
  const [mode, setMode] = useState<'generate' | 'edit'>(
    initialImageDataUrl ? 'edit' : 'generate'
  );
  const [prompt, setPrompt] = useState('');
  const [baseImageUrl, setBaseImageUrl] = useState<string | null>(initialImageDataUrl);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [bannerText, setBannerText] = useState('');
  const [bannerColor, setBannerColor] = useState('#FFFFFF');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!baseImageUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const isSwapped = rotation % 180 !== 0;
      canvas.width = isSwapped ? img.height : img.width;
      canvas.height = isSwapped ? img.width : img.height;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();

      if (bannerText.trim()) {
        const fontSize = Math.max(24, Math.round(canvas.width * 0.045));
        ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(9, 9, 11, 0.72)';
        const barHeight = fontSize * 1.8;
        ctx.fillRect(0, canvas.height - barHeight, canvas.width, barHeight);
        ctx.fillStyle = bannerColor;
        ctx.fillText(bannerText.trim(), canvas.width / 2, canvas.height - barHeight * 0.32);
      }
    };
    img.src = baseImageUrl;
  }, [baseImageUrl, brightness, contrast, saturation, rotation, bannerText, bannerColor]);

  const handleUploadLocalImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBaseImageUrl(reader.result as string);
      setMode('edit');
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGenerateOrEdit = async () => {
    if (!prompt.trim() || loading) return;
    if (!onUseCredit()) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      let sourceImageBase64 = '';
      let sourceMimeType = 'image/png';

      if (mode === 'edit' && baseImageUrl && baseImageUrl.startsWith('data:')) {
        const [header, b64] = baseImageUrl.split(',');
        sourceImageBase64 = b64 || '';
        sourceMimeType = header.match(/data:(.*?);/)?.[1] || 'image/png';
      }

      const res = await fetch('/api/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: mode,
          prompt: prompt.trim(),
          sourceImageBase64,
          sourceMimeType,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Image generation failed.');
      }

      if (data.imageBase64) {
        setBaseImageUrl(`data:${data.mimeType || 'image/png'};base64,${data.imageBase64}`);
      } else if (data.imageUrl) {
        setBaseImageUrl(data.imageUrl);
      } else {
        throw new Error('No image returned from AI engine.');
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Image generation failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `AscendAI-Studio-${Date.now()}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md">
      <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500">
              <Wand2 className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">AscendAI Image Creation &amp; Editing Studio</h2>
              <p className="text-xs text-zinc-400">
                Create visuals with AI, edit photos, add text banners &amp; export PNGs
              </p>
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

        {/* Workspace */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left Canvas Preview */}
          <div className="flex flex-col items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 lg:col-span-7">
            <div className="flex min-h-[260px] w-full flex-1 items-center justify-center overflow-hidden rounded-xl border border-dashed border-zinc-800 bg-zinc-950 p-2">
              {baseImageUrl ? (
                <canvas
                  ref={canvasRef}
                  className="max-h-[420px] max-w-full rounded-lg object-contain shadow-lg"
                />
              ) : (
                <div className="p-6 text-center text-zinc-500">
                  <Sparkles className="mx-auto mb-2 h-8 w-8 text-cyan-400" />
                  <p className="text-sm font-bold text-zinc-300">No Image Loaded Yet</p>
                  <p className="mt-1 text-xs">
                    Generate a brand-new image with AI on the right, or upload a photo to edit.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-2">
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadLocalImage}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
              >
                <Upload className="h-3.5 w-3.5 text-cyan-400" />
                <span>Upload Image</span>
              </button>

              {baseImageUrl && (
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PNG</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Controls */}
          <div className="space-y-4 lg:col-span-5">
            {/* AI Engine Box */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                  AI Image Engine
                </span>
                <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setMode('generate')}
                    className={`rounded-md px-2.5 py-1 font-bold ${
                      mode === 'generate' ? 'bg-cyan-500 text-zinc-950' : 'text-zinc-400'
                    }`}
                  >
                    Create New
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('edit')}
                    className={`rounded-md px-2.5 py-1 font-bold ${
                      mode === 'edit' ? 'bg-violet-600 text-white' : 'text-zinc-400'
                    }`}
                  >
                    Edit Photo
                  </button>
                </div>
              </div>

              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  mode === 'generate'
                    ? 'Describe a professional image or banner to create...'
       : 'Describe what to change on your uploaded photo...'
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none"
              />

              {errorMsg && <p className="mt-2 text-xs text-rose-400">{errorMsg}</p>}

              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={handleGenerateOrEdit}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-2.5 text-xs font-bold text-white shadow hover:opacity-95 disabled:opacity-40"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {loading
                    ? 'Creating Visual...'
                    : mode === 'generate'
                    ? 'Create Image with AI'
                    : 'Apply AI Edit'}
                </span>
              </button>
            </div>

            {/* Precision Sliders & Text Banner */}
            <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-zinc-300">
                  <Sliders className="h-3.5 w-3.5 text-cyan-400" />
                  Precision Image Adjustments
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="inline-flex items-center gap-1 text-zinc-300 hover:text-white"
                  >
                    <RotateCw className="h-3 w-3" /> Rotate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBrightness(100);
                      setContrast(100);
                      setSaturation(100);
                      setRotation(0);
                      setBannerText('');
                    }}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
                  >
                    <RefreshCw className="h-3 w-3" /> Reset
                  </button>
                </div>
              </div>

              <div>
                <label className="text-zinc-400">Brightness ({brightness}%)</label>
                <input
                  type="range"
                  min={40}
                  max={180}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="mt-1 w-full accent-cyan-400"
                />
              </div>

              <div>
                <label className="text-zinc-400">Contrast ({contrast}%)</label>
                <input
                  type="range"
                  min={40}
                  max={180}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="mt-1 w-full accent-cyan-400"
                />
              </div>

              <div>
                <label className="text-zinc-400">Saturation ({saturation}%)</label>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={saturation}
                  onChange={(e) => setSaturation(Number(e.target.value))}
                  className="mt-1 w-full accent-cyan-400"
                />
              </div>

              <div>
                <label className="inline-flex items-center gap-1 text-zinc-400">
                  <Type className="h-3 w-3" /> Banner / Text Overlay (Optional)
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={bannerText}
                    onChange={(e) => setBannerText(e.target.value)}
                    placeholder="e.g. #OPENTOWORK • SENIOR ENGINEER"
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="color"
                    value={bannerColor}
                    onChange={(e) => setBannerColor(e.target.value)}
                    className="h-9 w-10 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 p-1"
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

 

 
