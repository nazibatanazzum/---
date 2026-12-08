import React, { useRef, useState } from 'react';
import { Eraser, Upload, Check } from 'lucide-react';
import { fileToCompressedDataUrl } from '../utils/bengali';

interface SignaturePadProps {
  label: string;
  value?: string;
  onChange: (dataUrl: string) => void;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({ label, value, onChange }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawing) return;
    setDrawing(false);
    if (canvasRef.current) {
      onChange(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChange('');
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file, 320);
    onChange(dataUrl);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-950/50">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</span>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 cursor-pointer hover:underline">
            <Upload className="w-3.5 h-3.5" />
            <span>ছবি আপলোড</span>
            <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={clearPad}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>মুছুন</span>
          </button>
        </div>
      </div>

      {value ? (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-white border border-slate-200 p-2">
          <img src={value} alt={label} className="h-14 object-contain" />
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <Check className="w-3.5 h-3.5" /> সংরক্ষিত
          </span>
        </div>
      ) : (
        <div className="rounded-lg bg-white border border-dashed border-slate-300 overflow-hidden">
          <canvas
            ref={canvasRef}
            width={360}
            height={100}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-24 touch-none cursor-crosshair block"
          />
          <div className="text-[10px] text-center text-slate-400 py-1 border-t border-slate-100">
            এখানে আঙুল বা মাউস দিয়ে স্বাক্ষর আঁকুন অথবা ছবি আপলোড করুন
          </div>
        </div>
      )}
    </div>
  );
};
