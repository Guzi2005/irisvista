import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Palette, Sparkles, Save, Sliders, RefreshCw, Loader2, Columns, Rows, Pipette, Sun, Contrast, Droplets } from 'lucide-react';
import { matchChineseColorName, rgbToHex, type StripeEntry } from '@/src/utils/colorUtils';
import { supabaseAdminPatch } from '@/src/lib/supabase';

// ========== Types ==========
interface Stripe {
  id: string;
  r: number;
  g: number;
  b: number;
  name: string;
  percent: number;
  basePercent: number;
  coefficient: number;
}

interface IrisLoomPanelProps {
  imageUrl: string;
  imageId?: number;
  onDone: () => void;
  onClose: () => void;
}

// ========== Image adjustment helpers ==========
function adjustBrightness(rgb: {r:number,g:number,b:number}, amount: number) {
  const f = 1 + amount / 100;
  return {
    r: Math.min(255, Math.max(0, Math.round(rgb.r * f))),
    g: Math.min(255, Math.max(0, Math.round(rgb.g * f))),
    b: Math.min(255, Math.max(0, Math.round(rgb.b * f))),
  };
}
function adjustContrast(rgb: {r:number,g:number,b:number}, amount: number) {
  const f = (259 * (amount + 255)) / (255 * (259 - amount));
  return {
    r: Math.min(255, Math.max(0, Math.round(f * (rgb.r - 128) + 128))),
    g: Math.min(255, Math.max(0, Math.round(f * (rgb.g - 128) + 128))),
    b: Math.min(255, Math.max(0, Math.round(f * (rgb.b - 128) + 128))),
  };
}
function adjustHue(rgb: {r:number,g:number,b:number}, amount: number) {
  const { r, g, b } = rgb;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max === min) return rgb;
  const d = max - min;
  const l = (max + min) / 2;
  const s = l > 128 ? d / (510 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d) + (g < b ? 6 : 0);
  else if (max === g) h = ((b - r) / d) + 2;
  else h = ((r - g) / d) + 4;
  h = (h * 60 + amount) % 360;
  if (h < 0) h += 360;
  const c = (1 - Math.abs(2 * l / 255 - 1)) * s * 255;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let [rr, gg, bb] = [0, 0, 0];
  if (h < 60) [rr, gg, bb] = [c, x, 0];
  else if (h < 120) [rr, gg, bb] = [x, c, 0];
  else if (h < 180) [rr, gg, bb] = [0, c, x];
  else if (h < 240) [rr, gg, bb] = [0, x, c];
  else if (h < 300) [rr, gg, bb] = [x, 0, c];
  else [rr, gg, bb] = [c, 0, x];
  return {
    r: Math.min(255, Math.max(0, Math.round(rr + m))),
    g: Math.min(255, Math.max(0, Math.round(gg + m))),
    b: Math.min(255, Math.max(0, Math.round(bb + m))),
  };
}

// ========== Component ==========
export const IrisLoomPanel: React.FC<IrisLoomPanelProps> = ({
  imageUrl,
  imageId,
  onDone,
  onClose,
}) => {
  const [mode, setMode] = useState<'composition' | 'digitized'>('digitized');
  const [stripeMode, setStripeMode] = useState<'horizontal' | 'vertical'>('horizontal');
  const [generalizeLevel, setGeneralizeLevel] = useState(40);
  const [stripes, setStripes] = useState<Stripe[]>([]);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgAspect, setImgAspect] = useState<number>(1);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const imgCanvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Adjustment state
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [hue, setHue] = useState(0);
  const [showAdjust, setShowAdjust] = useState(false);

  // Eyedropper state
  const [eyedropperTarget, setEyedropperTarget] = useState<string | null>(null);

  // ========== Draw preview canvas ==========
  const drawPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || stripes.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    if (stripeMode === 'horizontal') {
      let x = 0;
      stripes.forEach(stripe => {
        const w = Math.max(1, Math.round((stripe.percent / 100) * W));
        ctx.fillStyle = rgbToHex(stripe.r, stripe.g, stripe.b);
        ctx.fillRect(x, 0, w, H);
        x += w;
      });
    } else {
      let y = 0;
      stripes.forEach(stripe => {
        const h = Math.max(1, Math.round((stripe.percent / 100) * H));
        ctx.fillStyle = rgbToHex(stripe.r, stripe.g, stripe.b);
        ctx.fillRect(0, y, W, h);
        y += h;
      });
    }
  }, [stripes, stripeMode]);

  useEffect(() => { drawPreview(); }, [drawPreview]);

  // ========== Load and adjust image ==========
  const loadAdjustedImage = useCallback(() => {
    return new Promise<HTMLCanvasElement>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.src = imageUrl;
      img.onload = () => {
        imgRef.current = img;
        setImgAspect(img.naturalHeight / img.naturalWidth);
        const canvas = document.createElement('canvas');
        const maxDim = 400;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(canvas); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Apply adjustments
        if (brightness !== 0 || contrast !== 0 || hue !== 0) {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            let rgb = { r: data[i], g: data[i+1], b: data[i+2] };
            if (brightness !== 0) rgb = adjustBrightness(rgb, brightness);
            if (contrast !== 0) rgb = adjustContrast(rgb, contrast);
            if (hue !== 0) rgb = adjustHue(rgb, hue);
            data[i] = rgb.r; data[i+1] = rgb.g; data[i+2] = rgb.b;
          }
          ctx.putImageData(imgData, 0, 0);
        }
        resolve(canvas);
      };
      img.onerror = () => resolve(document.createElement('canvas'));
    });
  }, [imageUrl, brightness, contrast, hue]);

  // ========== Core Extraction Algorithm ==========
  const extract = useCallback(async () => {
    if (!imageUrl) return;
    setIsExtracting(true);
    setStatusMsg('');

    const sourceCanvas = await loadAdjustedImage();
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;
    const ctx = sourceCanvas.getContext('2d');
    if (!ctx || width === 0 || height === 0) { setIsExtracting(false); return; }

    const imgData = ctx.getImageData(0, 0, width, height).data;

    // Sample corridor (25%-75% to avoid edges)
    const corridorStart = Math.floor(width * 0.25);
    const corridorEnd = Math.floor(width * 0.75);
    const rowsRgb: { r: number; g: number; b: number }[] = [];

    for (let y = 0; y < height; y++) {
      let rSum = 0, gSum = 0, bSum = 0, count = 0;
      for (let x = corridorStart; x < corridorEnd; x++) {
        const idx = (y * width + x) * 4;
        rSum += imgData[idx];
        gSum += imgData[idx + 1];
        bSum += imgData[idx + 2];
        count++;
      }
      rowsRgb.push({
        r: Math.round(rSum / count),
        g: Math.round(gSum / count),
        b: Math.round(bSum / count),
      });
    }

    let generatedStripes: Stripe[];

    if (mode === 'composition') {
      const mergeDist = 0.5 + (generalizeLevel / 100) * 599.5;
      interface Cluster { r: number; g: number; b: number; count: number; }
      const clusters: Cluster[] = [];

      rowsRgb.forEach((rowColor) => {
        let bestIdx = -1, minDist = Infinity;
        for (let i = 0; i < clusters.length; i++) {
          const c = clusters[i];
          const dist = Math.sqrt(
            (c.r - rowColor.r) ** 2 + (c.g - rowColor.g) ** 2 + (c.b - rowColor.b) ** 2
          );
          if (dist < minDist) { minDist = dist; bestIdx = i; }
        }
        if (bestIdx !== -1 && minDist < mergeDist) {
          const c = clusters[bestIdx];
          c.r = (c.r * c.count + rowColor.r) / (c.count + 1);
          c.g = (c.g * c.count + rowColor.g) / (c.count + 1);
          c.b = (c.b * c.count + rowColor.b) / (c.count + 1);
          c.count++;
        } else {
          clusters.push({ r: rowColor.r, g: rowColor.g, b: rowColor.b, count: 1 });
        }
      });

      let finalClusters = [...clusters];
      let changed = true;
      while (changed) {
        changed = false;
        let minPairDist = Infinity, pairA = -1, pairB = -1;
        for (let i = 0; i < finalClusters.length; i++) {
          for (let j = i + 1; j < finalClusters.length; j++) {
            const c1 = finalClusters[i], c2 = finalClusters[j];
            const dist = Math.sqrt((c1.r - c2.r) ** 2 + (c1.g - c2.g) ** 2 + (c1.b - c2.b) ** 2);
            if (dist < minPairDist) { minPairDist = dist; pairA = i; pairB = j; }
          }
        }
        if (pairA !== -1 && minPairDist < mergeDist * 1.1) {
          const c1 = finalClusters[pairA], c2 = finalClusters[pairB];
          const larger = c1.count >= c2.count ? c1 : c2;
          const smaller = c1.count >= c2.count ? c2 : c1;
          larger.r = (larger.r * larger.count + smaller.r * smaller.count) / (larger.count + smaller.count);
          larger.g = (larger.g * larger.count + smaller.g * smaller.count) / (larger.count + smaller.count);
          larger.b = (larger.b * larger.count + smaller.b * smaller.count) / (larger.count + smaller.count);
          larger.count += smaller.count;
          finalClusters.splice(c1.count >= c2.count ? pairB : pairA, 1);
          changed = true;
        }
      }

      finalClusters.sort((a, b) => b.count - a.count);
      const total = finalClusters.reduce((s, c) => s + c.count, 0) || 1;
      generatedStripes = finalClusters.map((c, i) => {
        const ratio = Math.max(2, Math.round((c.count / total) * 100));
        const r = Math.max(0, Math.min(255, Math.round(c.r)));
        const g = Math.max(0, Math.min(255, Math.round(c.g)));
        const b = Math.max(0, Math.min(255, Math.round(c.b)));
        return { id: `s-${i}-${Date.now()}`, r, g, b,
          name: matchChineseColorName(r, g, b), percent: ratio, basePercent: ratio, coefficient: 1.0 };
      });
    } else {
      const shiftThreshold = 0.2 + (generalizeLevel / 100) * 199.8;
      const segs: { r: number; g: number; b: number; rowCount: number }[] = [];
      let cur = { r: rowsRgb[0].r, g: rowsRgb[0].g, b: rowsRgb[0].b, rowCount: 1 };

      for (let y = 1; y < height; y++) {
        const rc = rowsRgb[y];
        const diff = Math.sqrt((cur.r - rc.r) ** 2 + (cur.g - rc.g) ** 2 + (cur.b - rc.b) ** 2);
        if (diff < shiftThreshold) {
          const w = cur.rowCount;
          cur.r = Math.round((cur.r * w + rc.r) / (w + 1));
          cur.g = Math.round((cur.g * w + rc.g) / (w + 1));
          cur.b = Math.round((cur.b * w + rc.b) / (w + 1));
          cur.rowCount++;
        } else {
          segs.push({ ...cur });
          cur = { r: rc.r, g: rc.g, b: rc.b, rowCount: 1 };
        }
      }
      segs.push({ ...cur });

      const clean: typeof segs = [];
      for (const seg of segs) {
        if (seg.rowCount >= 1 || clean.length === 0) clean.push(seg);
        else {
          const prev = clean[clean.length - 1];
          const nw = prev.rowCount + seg.rowCount;
          prev.r = Math.round((prev.r * prev.rowCount + seg.r * seg.rowCount) / nw);
          prev.g = Math.round((prev.g * prev.rowCount + seg.g * seg.rowCount) / nw);
          prev.b = Math.round((prev.b * prev.rowCount + seg.b * seg.rowCount) / nw);
          prev.rowCount = nw;
        }
      }

      const total = clean.reduce((s, seg) => s + seg.rowCount, 0) || 1;
      generatedStripes = clean.map((seg, i) => {
        const ratio = Math.max(2, Math.round((seg.rowCount / total) * 100));
        const r = Math.max(0, Math.min(255, seg.r));
        const g = Math.max(0, Math.min(255, seg.g));
        const b = Math.max(0, Math.min(255, seg.b));
        return { id: `s-${i}-${Date.now()}`, r, g, b,
          name: matchChineseColorName(r, g, b), percent: ratio, basePercent: ratio, coefficient: 1.0 };
      });
    }

    const totalRatio = generatedStripes.reduce((s, st) => s + st.percent, 0);
    if (generatedStripes.length > 0 && totalRatio !== 100) {
      generatedStripes[0].percent += (100 - totalRatio);
      generatedStripes[0].basePercent += (100 - totalRatio);
    }

    setStripes(generatedStripes);
    setIsExtracting(false);
    setImgLoaded(true);
  }, [imageUrl, mode, generalizeLevel, brightness, contrast, hue, loadAdjustedImage]);

  // Auto-extract on mount and when params change
  useEffect(() => { extract(); }, [extract]);

  // ========== Eyedropper: pick color from image ==========
  const handleImageClick = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = imgCanvasRef.current;
    if (!canvas || !eyedropperTarget) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round((e.clientX - rect.left) * (canvas.width / rect.width));
    const y = Math.round((e.clientY - rect.top) * (canvas.height / rect.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pixel = ctx.getImageData(x, y, 1, 1).data;
    const [r, g, b] = [pixel[0], pixel[1], pixel[2]];

    setStripes(prev => prev.map(s =>
      s.id === eyedropperTarget
        ? { ...s, r, g, b, name: matchChineseColorName(r, g, b) }
        : s
    ));
    setEyedropperTarget(null);
  }, [eyedropperTarget]);

  // ========== Draw adjusted image on canvas ==========
  useEffect(() => {
    const draw = async () => {
      const canvas = imgCanvasRef.current;
      if (!canvas) return;
      const sourceCanvas = await loadAdjustedImage();
      canvas.width = sourceCanvas.width;
      canvas.height = sourceCanvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(sourceCanvas, 0, 0);
    };
    draw();
  }, [loadAdjustedImage]);

  // ========== Save to Supabase (JSONB → images.stripes_data) ==========
  const handleSave = async () => {
    if (!imageId || stripes.length === 0) return;
    setIsSaving(true);
    setStatusMsg('');

    try {
      const baseUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const serviceKey = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

      const stripesJson: StripeEntry[] = stripes.map(s => ({
        r: s.r, g: s.g, b: s.b,
        ratio: s.percent, name: s.name,
      }));

      const res = await fetch(`${baseUrl}/rest/v1/images?image_id=eq.${imageId}`, {
        method: 'PATCH',
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${serviceKey || anonKey}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
        body: JSON.stringify({ stripes_data: stripesJson }),
      });

      if (res.ok) {
        const updated = await res.json();
        if (!updated || updated.length === 0) {
          setStatusMsg('保存失败：图片 ID 不存在或无写入权限');
        } else {
          setStatusMsg(`已保存 ${stripesJson.length} 条色卡`);
          setTimeout(() => onDone(), 1500);
        }
      } else {
        const err = await res.text();
        setStatusMsg('保存失败: ' + err.slice(0, 80));
      }
    } catch (e: any) {
      setStatusMsg('保存失败: ' + (e.message || '未知错误'));
    } finally {
      setIsSaving(false);
    }
  };

  // ========== Render ==========
  const isHorizontal = stripeMode === 'horizontal';
  // Portrait images (>1.2 aspect ratio) always use side-by-side layout regardless of stripe mode
  const isPortrait = imgAspect > 1.2;
  const useSideBySide = isHorizontal || isPortrait;

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-iris-primary" />
          <span className="text-iris-dark-brown font-semibold text-sm">IRISLOOM 色卡提取</span>
        </div>
        <div className="flex items-center gap-3">
          {/* Stripe direction toggle */}
          <div className="flex rounded-lg border border-iris-secondary/30 overflow-hidden">
            <button
              onClick={() => setStripeMode('horizontal')}
              className={`px-2 py-1 text-[10px] font-medium transition-colors flex items-center gap-1 ${
                isHorizontal
                  ? 'bg-iris-primary/20 text-iris-primary'
                  : 'bg-iris-secondary/10 text-iris-dark-brown/40 hover:text-iris-dark-brown/60'
              }`}
              title="横条纹"
            >
              <Columns size={12} />
              横
            </button>
            <button
              onClick={() => setStripeMode('vertical')}
              className={`px-2 py-1 text-[10px] font-medium transition-colors flex items-center gap-1 ${
                !isHorizontal
                  ? 'bg-iris-primary/20 text-iris-primary'
                  : 'bg-iris-secondary/10 text-iris-dark-brown/40 hover:text-iris-dark-brown/60'
              }`}
              title="竖条纹"
            >
              <Rows size={12} />
              竖
            </button>
          </div>
          <span className="text-[11px] text-iris-dark-brown/40">色彩织机算法</span>
        </div>
      </div>

      {/* Main workspace: image + stripe preview side-by-side or stacked */}
      <div className={`flex gap-4 ${useSideBySide ? 'flex-row' : 'flex-col'}`}>
        {/* Image canvas */}
        <div className={`${useSideBySide ? 'flex-1' : 'w-full'} relative rounded-lg overflow-hidden border border-iris-secondary/30 bg-iris-secondary/10`}>
          <canvas
            ref={imgCanvasRef}
            className={`w-full touch-none ${isPortrait ? 'max-h-[55vh] object-contain' : ''} ${eyedropperTarget ? 'cursor-crosshair' : 'cursor-default'}`}
            onClick={handleImageClick}
            onPointerUp={handleImageClick}
          />
          {isExtracting && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2">
              <Loader2 size={20} className="text-iris-primary animate-spin" />
              <span className="text-white text-sm">提取中...</span>
            </div>
          )}
          {eyedropperTarget && (
            <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-iris-primary text-white text-[11px] px-3 py-1 rounded-full pointer-events-none">
              点击图片吸取颜色
            </div>
          )}
        </div>

        {/* Stripe preview canvas */}
        <div className={`${useSideBySide ? 'w-24 shrink-0' : 'h-24 shrink-0'} relative rounded-lg overflow-hidden border border-iris-secondary/30`}>
          <canvas
            ref={previewCanvasRef}
            className="w-full h-full"
            width={useSideBySide ? 80 : 400}
            height={useSideBySide ? 400 : 80}
          />
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-3">
        {/* Mode toggle */}
        <div className="flex items-center gap-2">
          <span className="text-iris-dark-brown/50 text-xs shrink-0">模式</span>
          <div className="flex rounded-lg border border-iris-secondary/30 overflow-hidden">
            <button
              onClick={() => setMode('digitized')}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'digitized'
                  ? 'bg-iris-primary/20 text-iris-primary'
                  : 'bg-iris-secondary/10 text-iris-dark-brown/40 hover:text-iris-dark-brown/60'
              }`}
            >
              数字化
            </button>
            <button
              onClick={() => setMode('composition')}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'composition'
                  ? 'bg-iris-primary/20 text-iris-primary'
                  : 'bg-iris-secondary/10 text-iris-dark-brown/40 hover:text-iris-dark-brown/60'
              }`}
            >
              构成色卡
            </button>
          </div>
        </div>

        {/* Generalization slider */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-iris-dark-brown/50 text-xs flex items-center gap-1">
              <Sliders size={12} /> 概括度
            </label>
            <span className="text-[11px] text-iris-dark-brown/30">{generalizeLevel}%</span>
          </div>
          <input
            type="range"
            min="1"
            max="100"
            value={generalizeLevel}
            onChange={e => setGeneralizeLevel(Number(e.target.value))}
            className="w-full h-3 rounded-full appearance-none cursor-pointer
              bg-iris-secondary/20
              [&::-webkit-slider-thumb]:appearance-none
              [&::-webkit-slider-thumb]:w-6
              [&::-webkit-slider-thumb]:h-6
              [&::-webkit-slider-thumb]:rounded-full
              [&::-webkit-slider-thumb]:bg-iris-primary
              [&::-webkit-slider-thumb]:cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-iris-dark-brown/30 mt-0.5">
            <span>高保真</span>
            <span>强概括</span>
          </div>
        </div>

        {/* Adjustment toggle */}
        <button
          onClick={() => setShowAdjust(prev => !prev)}
          className="flex items-center gap-1.5 text-xs text-iris-dark-brown/50 hover:text-iris-primary transition-colors"
        >
          <Sun size={12} />
          {showAdjust ? '收起调节' : '图像调节'}
        </button>

        {/* Adjustment sliders */}
        {showAdjust && (
          <div className="space-y-3 bg-iris-secondary/5 rounded-lg p-3 border border-iris-secondary/20">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-iris-dark-brown/50 text-[11px] flex items-center gap-1">
                  <Sun size={10} /> 亮度
                </label>
                <span className="text-[10px] text-iris-dark-brown/30">{brightness > 0 ? '+' : ''}{brightness}</span>
              </div>
              <input
                type="range" min="-50" max="50" value={brightness}
                onChange={e => setBrightness(Number(e.target.value))}
                className="w-full h-1 rounded-full appearance-none cursor-pointer bg-iris-secondary/20 accent-iris-primary"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-iris-dark-brown/50 text-[11px] flex items-center gap-1">
                  <Contrast size={10} /> 对比度
                </label>
                <span className="text-[10px] text-iris-dark-brown/30">{contrast > 0 ? '+' : ''}{contrast}</span>
              </div>
              <input
                type="range" min="-50" max="50" value={contrast}
                onChange={e => setContrast(Number(e.target.value))}
                className="w-full h-1 rounded-full appearance-none cursor-pointer bg-iris-secondary/20 accent-iris-primary"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-iris-dark-brown/50 text-[11px] flex items-center gap-1">
                  <Droplets size={10} /> 色相
                </label>
                <span className="text-[10px] text-iris-dark-brown/30">{hue > 0 ? '+' : ''}{hue}°</span>
              </div>
              <input
                type="range" min="-180" max="180" value={hue}
                onChange={e => setHue(Number(e.target.value))}
                className="w-full h-1 rounded-full appearance-none cursor-pointer bg-iris-secondary/20 accent-iris-primary"
              />
            </div>
            <button
              onClick={() => { setBrightness(0); setContrast(0); setHue(0); }}
              className="text-[11px] text-iris-dark-brown/40 hover:text-iris-primary transition-colors"
            >
              重置调节
            </button>
          </div>
        )}

        {/* Re-extract button */}
        <button
          onClick={extract}
          disabled={isExtracting}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-lg
            bg-iris-secondary/10 border border-iris-secondary/30 text-iris-dark-brown/50 text-xs
            hover:text-iris-dark-brown hover:border-iris-primary/50 transition-colors
            disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw size={14} className={isExtracting ? 'animate-spin' : ''} />
          {isExtracting ? '提取中...' : '重新提取'}
        </button>
      </div>

      {/* Stripe ribbon + color list */}
      {stripes.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-iris-dark-brown/50 text-xs">
              <Palette size={12} className="inline mr-1" />
              提取到 {stripes.length} 种颜色
            </span>
          </div>

          {/* Editable color grid */}
          <div className={`grid gap-1.5 ${isHorizontal ? 'grid-cols-2' : 'grid-cols-4'}`}>
            {stripes.map(stripe => {
              const hex = rgbToHex(stripe.r, stripe.g, stripe.b);
              const isTarget = eyedropperTarget === stripe.id;
              return (
                <div
                  key={stripe.id}
                  className={`flex items-center gap-2 text-xs p-1.5 rounded-lg border transition-all cursor-pointer ${
                    isTarget
                      ? 'border-iris-primary bg-iris-primary/10'
                      : 'border-iris-dark-brown/10 hover:border-iris-primary/40'
                  }`}
                  onClick={() => setEyedropperTarget(isTarget ? null : stripe.id)}
                >
                  <div
                    className="w-5 h-5 rounded shrink-0 border border-iris-dark-brown/15 relative"
                    style={{ backgroundColor: hex }}
                  >
                    {isTarget && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Pipette size={10} className="text-white drop-shadow" />
                      </div>
                    )}
                  </div>
                  <span className="text-iris-dark-brown/60 truncate">{stripe.name}</span>
                  <span className="text-iris-dark-brown/30 ml-auto font-mono text-[10px]">({stripe.r},{stripe.g},{stripe.b})</span>
                </div>
              );
            })}
          </div>

          {/* Compact stripe ribbon */}
          <div className="flex rounded-lg overflow-hidden border border-iris-secondary/30 h-8">
            {stripes.map(stripe => {
              const hex = rgbToHex(stripe.r, stripe.g, stripe.b);
              return (
              <div
                key={stripe.id}
                className="h-full flex items-center justify-center text-[9px] font-mono text-white/80 transition-all hover:brightness-125"
                style={{
                  backgroundColor: hex,
                  width: `${stripe.percent}%`,
                  minWidth: '20px',
                  textShadow: '0 0 3px rgba(0,0,0,0.7)',
                }}
                title={`${stripe.name} (${stripe.r},${stripe.g},${stripe.b}) — ${stripe.percent}%`}
              >
                {stripe.percent > 8 ? stripe.name.slice(0, 2) : ''}
              </div>
            )})}
          </div>
        </div>
      )}

      {/* Status message */}
      {statusMsg && (
        <div className={`text-xs px-3 py-2 rounded-lg ${
          statusMsg.includes('失败')
            ? 'bg-red-50 text-red-700 border border-red-200'
            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
        }`}>
          {statusMsg}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-3 pt-1">
        <button
          onClick={onClose}
          className="flex-1 py-3.5 rounded-lg border border-iris-secondary/30 text-iris-dark-brown/50 text-sm
            hover:text-iris-dark-brown hover:border-iris-primary/50 transition-colors"
        >
          跳过
        </button>
        <button
          onClick={imageId ? handleSave : onDone}
          disabled={isSaving || stripes.length === 0}
          className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-lg
            bg-iris-primary hover:bg-iris-primary/90 text-white font-bold text-sm
            transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isSaving ? (
            <><Loader2 size={16} className="animate-spin" /> 保存中...</>
          ) : imageId ? (
            <><Save size={16} /> 保存色卡</>
          ) : (
            <>完成本地体验</>
          )}
        </button>
      </div>
    </div>
  );
};
