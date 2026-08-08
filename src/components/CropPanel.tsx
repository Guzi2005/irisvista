import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Scissors, Trash2, ArrowRight, Plus } from 'lucide-react';

interface CropRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
}

interface CropPanelProps {
  imageUrl: string;
  onDone: (crops: CropRect[]) => void;
  onSkip: () => void;
}

export const CropPanel: React.FC<CropPanelProps> = ({ imageUrl, onDone, onSkip }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [crops, setCrops] = useState<CropRect[]>([]);
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 });
  const [scale, setScale] = useState(1);

  // Load image and draw on canvas
  useEffect(() => {
    if (!imageUrl) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imageUrl;
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const maxW = container.clientWidth - 32;
      const maxH = container.clientHeight - 32;
      const s = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);
      setScale(s);

      const w = Math.floor(img.naturalWidth * s);
      const h = Math.floor(img.naturalHeight * s);
      setImgSize({ w, h });

      canvas.width = w;
      canvas.height = h;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';

      const ctx = canvas.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0, w, h);
    };
  }, [imageUrl]);

  // Redraw canvas with crops overlay
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // Draw existing crops
    crops.forEach((crop, idx) => {
      ctx.strokeStyle = '#c8a96e';
      ctx.lineWidth = 2;
      ctx.strokeRect(crop.x, crop.y, crop.w, crop.h);
      ctx.fillStyle = 'rgba(200, 169, 110, 0.15)';
      ctx.fillRect(crop.x, crop.y, crop.w, crop.h);
      // Label
      ctx.fillStyle = '#c8a96e';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${idx + 1}`, crop.x + 4, crop.y + 14);
    });

    // Draw active drag
    if (dragStart && dragCurrent) {
      const x = Math.min(dragStart.x, dragCurrent.x);
      const y = Math.min(dragStart.y, dragCurrent.y);
      const w = Math.abs(dragCurrent.x - dragStart.x);
      const h = Math.abs(dragCurrent.y - dragStart.y);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(x, y, w, h);
    }
  }, [crops, dragStart, dragCurrent]);

  useEffect(() => { redraw(); }, [redraw]);

  const getCanvasPos = (e: React.MouseEvent | React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const pos = getCanvasPos(e);
    setDragging(true);
    setDragStart(pos);
    setDragCurrent(pos);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setDragCurrent(getCanvasPos(e));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragging || !dragStart || !dragCurrent) {
      setDragging(false);
      setDragStart(null);
      setDragCurrent(null);
      return;
    }

    const x = Math.min(dragStart.x, dragCurrent.x);
    const y = Math.min(dragStart.y, dragCurrent.y);
    const w = Math.abs(dragCurrent.x - dragStart.x);
    const h = Math.abs(dragCurrent.y - dragStart.y);

    if (w > 20 && h > 20) {
      // Extract crop data URL
      const canvas = canvasRef.current;
      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const octx = offscreen.getContext('2d');
      if (octx && canvas) {
        octx.drawImage(canvas, x, y, w, h, 0, 0, w, h);
        const dataUrl = offscreen.toDataURL('image/jpeg', 0.92);
        setCrops(prev => [...prev, { id: `crop-${Date.now()}-${Math.random()}`, x, y, w, h, dataUrl }]);
      }
    }

    setDragging(false);
    setDragStart(null);
    setDragCurrent(null);
  };

  const removeCrop = (id: string) => {
    setCrops(prev => prev.filter(c => c.id !== id));
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Scissors size={16} className="text-iris-primary" />
          <span className="text-iris-dark-brown font-semibold text-sm">特写图取样</span>
        </div>
        <span className="text-[11px] text-iris-dark-brown/40">拖拽框选特写区域</span>
      </div>

      {/* Main: left thumbnails + right canvas */}
      <div className="flex flex-1 min-h-0 gap-4">
        {/* Left: crop thumbnails list */}
        <div className="w-28 shrink-0 flex flex-col">
          <div className="text-[11px] text-iris-dark-brown/50 mb-2">
            已框选 {crops.length} 张
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {crops.map((crop, idx) => (
              <div key={crop.id} className="relative group">
                <img
                  src={crop.dataUrl}
                  alt={`特写 ${idx + 1}`}
                  className="w-full aspect-square object-cover rounded border border-iris-secondary/30"
                />
                <span className="absolute top-0.5 left-0.5 bg-iris-primary text-white text-[9px] font-bold px-1 rounded">
                  {idx + 1}
                </span>
                <button
                  onClick={() => removeCrop(crop.id)}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 size={9} />
                </button>
              </div>
            ))}
            {crops.length === 0 && (
              <div className="text-[11px] text-iris-dark-brown/30 text-center py-4">
                框选区域后<br />缩略图将显示在这里
              </div>
            )}
          </div>
        </div>

        {/* Right: canvas area */}
        <div
          ref={containerRef}
          className="flex-1 min-h-0 bg-iris-dark-brown/5 rounded-lg border border-iris-secondary/20 flex items-center justify-center overflow-hidden relative"
        >
          {imageUrl ? (
            <canvas
              ref={canvasRef}
              className="cursor-crosshair touch-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            />
          ) : (
            <div className="text-iris-dark-brown/30 text-xs">等待图片...</div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-3 mt-auto">
        <button
          onClick={onSkip}
          className="flex-1 py-2.5 rounded-lg border border-iris-secondary/30 text-iris-dark-brown/50 text-sm hover:text-iris-dark-brown hover:border-iris-primary/50 transition-colors"
        >
          跳过
        </button>
        <button
          onClick={() => onDone(crops)}
          disabled={crops.length === 0}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg bg-iris-primary hover:bg-iris-primary/90 text-white font-bold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ArrowRight size={16} />
          下一步
        </button>
      </div>
    </div>
  );
};
