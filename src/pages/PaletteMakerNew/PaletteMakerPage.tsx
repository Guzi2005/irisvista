import { useNavigate } from 'react-router-dom';
import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Upload,
  Check,
  Copy,
  Download,
  Palette,
  Plus,
  Trash2,
  Sliders,
  Sparkles,
  Sparkle,
  Undo2,
  Loader2,
  Paintbrush,
  RotateCw,
  ArrowRight,
  ImagePlus,
  FileCode,
  FileDown,
  Monitor,
} from 'lucide-react';
import { TRADITIONAL_COLORS } from '../PaletteMaker/paletteTypes';
import { matchChineseColorName } from '@/src/utils/colorUtils';
import { SubmissionModal } from '../PaletteMaker/SubmissionModal';
import { ExportModal } from './ExportModal';
import { supabase, supabaseAdminPatch } from '@/src/lib/supabase';
import { useAuth } from '@/src/contexts/AuthContext';
import { useIsMobile } from '@/src/lib/useIsMobile';

// Color name matching via 901-entry Chinese color dictionary (Euclidean distance)
function getPreciseColorName(hex: string): string {
  const clean = hex.startsWith("#") ? hex : "#" + hex;
  const r = parseInt(clean.slice(1, 3), 16) || 0;
  const g = parseInt(clean.slice(3, 5), 16) || 0;
  const b = parseInt(clean.slice(5, 7), 16) || 0;
  return matchChineseColorName(r, g, b);
}

// Demo sample
const DEMO_SAMPLE = { name: '人像风情原色', url: '/real_tibetan_portrait.jpg' };

export const PaletteMakerPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const handleGoBack = () => { navigate('/'); };

  // ---- State (unchanged from original) ----
  const [mode, setMode] = useState<'demo' | 'volunteer'>('demo');
  const [volunteerImages, setVolunteerImages] = useState<Array<{
    image_id: number; image_url: string; thumbnail_url: string | null;
    title: string | null; description: string | null;
  }>>([]);
  const [volunteerLoading, setVolunteerLoading] = useState(false);
  const [volunteerImageId, setVolunteerImageId] = useState<number | null>(null);
  const [submissionOpen, setSubmissionOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportInitialTab, setExportInitialTab] = useState<'css' | 'tailwind' | 'json'>('css');

  // Accordion state: which step is expanded (1,2,3). Default step 1.
  const [expandedStep, setExpandedStep] = useState<1 | 2 | 3>(1);

  const [imageSrc, setImageSrc] = useState<string | null>(DEMO_SAMPLE.url);
  const [dragActive, setDragActive] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  
  const [cropX, setCropX] = useState(20);
  const [cropY, setCropY] = useState(25);
  const [cropW, setCropW] = useState(60);
  const [cropH, setCropH] = useState(50);
  const [isDraggingCrop, setIsDraggingCrop] = useState<string | null>(null);
  const dragStartPos = useRef({ clientX: 0, clientY: 0, initialX: 0, initialY: 0, initialW: 0, initialH: 0 });
  const workspaceRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [closeupSrc, setCloseupSrc] = useState<string>('');
  const [visualMode, setVisualMode] = useState<'composition' | 'digitized' | 'from_zero'>('digitized');
  const [wovenColumns, setWovenColumns] = useState<1 | 2 | 3>(3);
  const [stripeRepeats, setStripeRepeats] = useState<number>(1);
  const [selectedStripeId, setSelectedStripeId] = useState<string | null>(null);
  const [brushSourceId, setBrushSourceId] = useState<string | null>(null);
  const [generalizeLevel, setGeneralizeLevel] = useState<number>(40);
  const [rotationAngle, setRotationAngle] = useState<number>(0);
  // Image adjustment sliders
  const [imageBrightness, setImageBrightness] = useState(100);
  const [imageContrast, setImageContrast] = useState(100);
  const [imageHue, setImageHue] = useState(0);
  const imageFilterStyle = `brightness(${imageBrightness}%) contrast(${imageContrast}%) hue-rotate(${imageHue}deg)`;
  const [paletteTitle, setPaletteTitle] = useState('「IRISLOOM」色彩复刻设计');
  const [stripes, setStripes] = useState<Array<{
    id: string; hex: string; name: string; percent: number; basePercent: number; coefficient: number;
  }>>([]);
  const [columnsData, setColumnsData] = useState<Array<Array<{
    id: string; hex: string; name: string; percent: number; basePercent: number; coefficient: number;
  }>>>([]);
  const [magnifierPos, setMagnifierPos] = useState<{ x: number; y: number; pixelHex: string; show: boolean; refW?: number; refH?: number }>({ x: 0, y: 0, pixelHex: '#000000', show: false });
  const [activeColumnIdx, setActiveColumnIdx] = useState<number>(0);
  const [undoHistory, setUndoHistory] = useState<Array<Array<Array<{
    id: string; hex: string; name: string; percent: number; basePercent: number; coefficient: number;
  }>>>>([]);
  const [isExtracting, setIsExtracting] = useState(false);
  const [exportFormat, setExportFormat] = useState<'css' | 'tailwind' | 'json'>('css');
  const [copied, setCopied] = useState(false);

  const updateStripesAndSync = (newStripesOrUpdater: typeof stripes | ((prev: typeof stripes) => typeof stripes)) => {
    if (typeof newStripesOrUpdater === 'function') {
      setStripes((prev) => {
        const next = newStripesOrUpdater(prev);
        setColumnsData(cols => {
          const updatedCols = [...cols];
          if (updatedCols[activeColumnIdx] !== undefined) updatedCols[activeColumnIdx] = next;
          return updatedCols;
        });
        return next;
      });
    } else {
      setStripes(newStripesOrUpdater);
      setColumnsData(cols => {
        const updatedCols = [...cols];
        if (updatedCols[activeColumnIdx] !== undefined) updatedCols[activeColumnIdx] = newStripesOrUpdater;
        return updatedCols;
      });
    }
  };

  const recalculatePercents = (currentStripes: Array<{
    id: string; hex: string; name: string; percent: number; basePercent: number; coefficient: number;
  }>) => {
    const scaled = currentStripes.map(s =>
      (s.basePercent || s.percent || 10) * (s.coefficient !== undefined ? s.coefficient : 1.0)
    );
    const totalScaled = scaled.reduce((a, b) => a + b, 0) || 1;
    const withComputed = currentStripes.map((s, idx) => ({
      ...s, percent: Math.max(1, Math.round((scaled[idx] / totalScaled) * 100))
    }));
    const total = withComputed.reduce((sum, s) => sum + s.percent, 0);
    if (total !== 100 && withComputed.length > 0) {
      withComputed[0].percent = Math.max(1, withComputed[0].percent + (100 - total));
    }
    return withComputed;
  };

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  // ---- Image & crop logic (mostly unchanged, with minor reorder) ----
  const updateCloseupImage = (imgSrc: string) => {
    if (!imgSrc) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous'; img.src = imgSrc;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const sourceW = img.naturalWidth; const sourceH = img.naturalHeight;
      const sx = (cropX / 100) * sourceW; const sy = (cropY / 100) * sourceH;
      const sw = (cropW / 100) * sourceW; const sh = (cropH / 100) * sourceH;
      const ar = sw / Math.max(sh, 1);
      const MAX_DIM = 400;
      let cW: number, cH: number;
      if (ar >= 1) { cW = MAX_DIM; cH = Math.round(MAX_DIM / ar); }
      else { cH = MAX_DIM; cW = Math.round(MAX_DIM * ar); }
      canvas.width = Math.max(1, cW); canvas.height = Math.max(1, cH);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setCloseupSrc(dataUrl);
      extractColorsFromDetail(dataUrl);
    };
    img.onerror = () => { setCloseupSrc(imgSrc); };
  };

  // ---- Color extraction (same as original) ----
  const extractColorsFromDetail = (detailBase64: string) => {
    setIsExtracting(true);
    const img = new Image();
    img.src = detailBase64;
    img.onload = () => {
      let sourceImg: HTMLImageElement | HTMLCanvasElement = img;
      if (rotationAngle !== 0) {
        const rotCanvas = document.createElement('canvas');
        const rotCtx = rotCanvas.getContext('2d');
        if (rotCtx) {
          const rad = (rotationAngle * Math.PI) / 180;
          const absRad = Math.abs(rad);
          const rotW = Math.ceil(img.naturalWidth * Math.cos(absRad) + img.naturalHeight * Math.sin(absRad));
          const rotH = Math.ceil(img.naturalWidth * Math.sin(absRad) + img.naturalHeight * Math.cos(absRad));
          rotCanvas.width = rotW; rotCanvas.height = rotH;
          rotCtx.translate(rotW / 2, rotH / 2); rotCtx.rotate(rad);
          rotCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
          sourceImg = rotCanvas;
        }
      }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const imgAr = sourceImg.width / Math.max(sourceImg.height, 1);
      const MAX_ANALYSIS_DIM = 150;
      let width: number, height: number;
      if (imgAr >= 1) { width = MAX_ANALYSIS_DIM; height = Math.round(MAX_ANALYSIS_DIM / imgAr); }
      else { height = MAX_ANALYSIS_DIM; width = Math.round(MAX_ANALYSIS_DIM * imgAr); }
      width = Math.max(1, width); height = Math.max(1, height);
      canvas.width = width; canvas.height = height;
      ctx.drawImage(sourceImg, 0, 0, width, height);
      const imgData = ctx.getImageData(0, 0, width, height).data;

      const colWidth = Math.floor(width / wovenColumns);
      const allColsData: Array<Array<{ id: string; hex: string; name: string; percent: number; basePercent: number; coefficient: number }>> = [];

      for (let col = 0; col < wovenColumns; col++) {
        const colStartX = col * colWidth;
        const colEndX = col === wovenColumns - 1 ? width : (col + 1) * colWidth;
        const margin = Math.floor((colEndX - colStartX) * 0.25);
        const scanStartX = colStartX + margin;
        const scanEndX = colEndX - margin;

        if (visualMode === 'composition') {
          const pixels: Array<[number, number, number]> = [];
          for (let y = 0; y < height; y++) {
            const rowMiddle = Math.min(height - 1, Math.floor(height * 0.5));
            if (y >= rowMiddle - Math.floor(height * 0.25) && y <= rowMiddle + Math.floor(height * 0.25)) {
              for (let x = scanStartX; x < scanEndX; x++) {
                const idx = (y * width + x) * 4;
                pixels.push([imgData[idx], imgData[idx + 1], imgData[idx + 2]]);
              }
            }
          }
          if (pixels.length === 0) continue;
          // Adaptive clustering
          const threshold = 15 + (generalizeLevel / 100) * 50;
          const clusters: Array<{ r: number; g: number; b: number; count: number }> = [];
          for (const [r, g, b] of pixels) {
            let matched = false;
            for (const c of clusters) {
              const dr = c.r - r, dg = c.g - g, db = c.b - b;
              if (Math.sqrt(dr * dr + dg * dg + db * db) <= threshold) {
                c.r = Math.round((c.r * c.count + r) / (c.count + 1));
                c.g = Math.round((c.g * c.count + g) / (c.count + 1));
                c.b = Math.round((c.b * c.count + b) / (c.count + 1));
                c.count++; matched = true; break;
              }
            }
            if (!matched) clusters.push({ r, g, b, count: 1 });
          }
          // Secondary merge
          const mergeThreshold = threshold * 0.7;
          const merged: typeof clusters = [];
          for (const c of clusters.sort((a, b) => b.count - a.count)) {
            let joined = false;
            for (const m of merged) {
              const dr = m.r - c.r, dg = m.g - c.g, db = m.b - c.b;
              if (Math.sqrt(dr * dr + dg * dg + db * db) <= mergeThreshold) { joined = true; break; }
            }
            if (!joined) merged.push(c);
          }
          const total = merged.reduce((s, c) => s + c.count, 0) || 1;
          allColsData.push(merged.map((c, i) => {
            const hex = '#' + [c.r, c.g, c.b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
            const pct = Math.max(1, Math.round((c.count / total) * 100));
            return { id: `comp-${col}-${i}-${Date.now()}`, hex, name: getPreciseColorName(hex), percent: pct, basePercent: pct, coefficient: 1.0 };
          }));
        } else {
          // digitized mode
          const rowData: Array<{ r: number; g: number; b: number }> = [];
          for (let y = 0; y < height; y++) {
            let sr = 0, sg = 0, sb = 0, cnt = 0;
            for (let x = scanStartX; x < scanEndX; x++) {
              const idx = (y * width + x) * 4;
              sr += imgData[idx]; sg += imgData[idx + 1]; sb += imgData[idx + 2]; cnt++;
            }
            if (cnt > 0) rowData.push({ r: Math.round(sr / cnt), g: Math.round(sg / cnt), b: Math.round(sb / cnt) });
          }
          if (rowData.length === 0) continue;
          const segments: Array<{ r: number; g: number; b: number; count: number }> = [];
          let current = { r: rowData[0].r, g: rowData[0].g, b: rowData[0].b, count: 1 };
          const diffThreshold = 18 + (generalizeLevel / 100) * 40;
          for (let i = 1; i < rowData.length; i++) {
            const dr = current.r - rowData[i].r, dg = current.g - rowData[i].g, db = current.b - rowData[i].b;
            if (Math.sqrt(dr * dr + dg * dg + db * db) <= diffThreshold) { current.count++; }
            else { segments.push({ ...current }); current = { r: rowData[i].r, g: rowData[i].g, b: rowData[i].b, count: 1 }; }
          }
          segments.push(current);
          // noise smoothing
          const smoothed: typeof segments = [];
          for (let i = 0; i < segments.length; i++) {
            if (segments[i].count === 1 && i > 0 && i < segments.length - 1) {
              const prev = segments[i - 1], next = segments[i + 1];
              const dp = Math.sqrt((prev.r - next.r) ** 2 + (prev.g - next.g) ** 2 + (prev.b - next.b) ** 2);
              if (dp <= diffThreshold * 1.2) { smoothed[smoothed.length - 1].count += 1; continue; }
            }
            smoothed.push({ ...segments[i] });
          }
          const total = smoothed.reduce((s, c) => s + c.count, 0) || 1;
          allColsData.push(smoothed.map((c, i) => {
            const hex = '#' + [c.r, c.g, c.b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
            const pct = Math.max(1, Math.round((c.count / total) * 100));
            return { id: `dig-${col}-${i}-${Date.now()}`, hex, name: getPreciseColorName(hex), percent: pct, basePercent: pct, coefficient: 1.0 };
          }));
        }
      }

      // Normalize per-column totals
      for (const col of allColsData) {
        const t = col.reduce((s, c) => s + c.percent, 0);
        if (t !== 100 && col.length > 0) col[0].percent = Math.max(1, col[0].percent + (100 - t));
      }

      setColumnsData(allColsData);
      setStripes(allColsData[0] || []);
      setActiveColumnIdx(0);
      setIsExtracting(false);
    };
    img.onerror = () => { setIsExtracting(false); };
  };

  useEffect(() => {
    if (closeupSrc) extractColorsFromDetail(closeupSrc);
  }, [generalizeLevel, wovenColumns, rotationAngle]);

  useEffect(() => {
    if (imageSrc) updateCloseupImage(imageSrc);
  }, [cropW, cropH, cropX, cropY, imageSrc]);

  // ---- Volunteer mode handlers ----
  useEffect(() => {
    if (mode === 'volunteer') {
      setVolunteerLoading(true);
      supabase
        .from('images')
        .select('image_id, image_url, thumbnail_url, title, description, crop_x, crop_y, crop_w, crop_h')
        .is('stripes_data', null)
        .is('parent_id', null)
        .order('created_at', { ascending: false })
        .limit(30)
        .then(({ data, error }) => {
          if (!error && data) {
            // Separate: images with crop go first, then images without crop
            const withCrop = data.filter((img: any) => img.crop_w != null && img.crop_h != null);
            const withoutCrop = data.filter((img: any) => img.crop_w == null || img.crop_h == null);
            setVolunteerImages([...withCrop, ...withoutCrop]);
          }
          setVolunteerLoading(false);
        });
    }
  }, [mode]);

  const handleModeSwitch = (m: 'demo' | 'volunteer') => {
    setMode(m);
    if (m === 'demo') {
      setImageSrc(DEMO_SAMPLE.url);
      setVolunteerImageId(null);
    }
  };

  const handleSelectVolunteerImage = (img: { image_id: number; image_url: string; thumbnail_url: string | null; title: string | null; description: string | null; crop_x?: number | null; crop_y?: number | null; crop_w?: number | null; crop_h?: number | null }) => {
    setImageSrc(img.image_url);
    setVolunteerImageId(img.image_id);
    setPaletteTitle((img.title || '未命名的服饰图像') + '色卡分析');
    // If image has crop data, auto-apply it and jump to step 2
    if (img.crop_w != null && img.crop_h != null) {
      setCropX(img.crop_x ?? 20);
      setCropY(img.crop_y ?? 25);
      setCropW(img.crop_w);
      setCropH(img.crop_h);
      setExpandedStep(2);
    }
  };

  // ---- File upload ----
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.type.startsWith('image/')) { triggerToast('请确保上传的是PNG或JPEG图片格式'); return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        setImageSrc(ev.target?.result as string);
        setPaletteTitle((file.name.split('.')[0] || '自传服饰细节') + '色卡提取');
      };
      reader.readAsDataURL(file);
    }
  };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setDragActive(true); };
  const handleDragLeave = () => { setDragActive(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (!file.type.startsWith('image/')) { triggerToast('请上传图片文件'); return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        setImageSrc(ev.target?.result as string);
        setPaletteTitle((file.name.split('.')[0] || '自备服饰细节') + '色卡提取');
      };
      reader.readAsDataURL(file);
    }
  };

  // ---- Stripe manipulation ----
  const handleStripeCoefficientChange = (idx: number, newValPercent: number) => {
    const updated = [...stripes];
    updated[idx].coefficient = newValPercent / 100;
    updateStripesAndSync(recalculatePercents(updated));
  };
  const handleDeleteStripe = (id: string) => {
    if (stripes.length <= 1) { triggerToast('色卡至少需要包含 1 种核心纯度色值'); return; }
    const filtered = stripes.filter(s => s.id !== id);
    const totalRemaining = filtered.reduce((sum, s) => sum + s.basePercent, 0) || 100;
    filtered.forEach(s => { s.percent = Math.max(1, Math.round((s.basePercent / totalRemaining) * 100)); s.coefficient = 1.0; });
    const total = filtered.reduce((sum, s) => sum + s.percent, 0);
    if (filtered.length > 0 && total !== 100) filtered[0].percent = Math.max(1, filtered[0].percent + (100 - total));
    updateStripesAndSync(filtered);
  };
  const handleAddStripe = () => {
    if (stripes.length >= 24) { triggerToast('精密色度库最多支持 24 种色标排布'); return; }
    const randomHex = TRADITIONAL_COLORS[Math.floor(Math.random() * TRADITIONAL_COLORS.length)].hex;
    const newStripe = { id: `stripe-add-${Date.now()}`, hex: randomHex, name: getPreciseColorName(randomHex), percent: 10, basePercent: 10, coefficient: 1.0 };
    const combined = [...stripes, newStripe];
    const totalBase = combined.reduce((acc, s) => acc + s.basePercent, 0) || 1;
    combined.forEach(s => { s.percent = Math.max(2, Math.round((s.basePercent / totalBase) * 100)); s.coefficient = 1.0; });
    const finalSum = combined.reduce((acc, s) => acc + s.percent, 0);
    if (finalSum !== 100 && combined.length > 0) combined[0].percent += (100 - finalSum);
    updateStripesAndSync(combined);
  };
  const handleStripeColorChange = (idx: number, hex: string) => {
    const updated = [...stripes]; updated[idx].hex = hex; updated[idx].name = getPreciseColorName(hex);
    updateStripesAndSync(updated);
  };
  const handleStripeNameChange = (idx: number, name: string) => {
    const updated = [...stripes]; updated[idx].name = name; updateStripesAndSync(updated);
  };

  // ---- Magnifier & closeup click ----
  const handleMagnifierMove = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!closeupSrc) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left; const y = e.clientY - rect.top;
    const pxX = Math.floor((x / rect.width) * 400);
    const pxY = Math.floor((y / rect.height) * 400);
    const imgObj = new Image(); imgObj.src = closeupSrc;
    imgObj.onload = () => {
      try {
        const canvas = document.createElement('canvas'); canvas.width = 400; canvas.height = 400;
        const ctx = canvas.getContext('2d'); if (!ctx) return;
        ctx.drawImage(imgObj, 0, 0, 400, 400);
        const pixelData = ctx.getImageData(Math.max(0, Math.min(399, pxX)), Math.max(0, Math.min(399, pxY)), 1, 1).data;
        const hex = '#' + [pixelData[0], pixelData[1], pixelData[2]].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
        setMagnifierPos({ x, y, pixelHex: hex, show: true, refW: rect.width, refH: rect.height });
      } catch { /* ignore */ }
    };
  };
  const handleMagnifierLeave = () => { setMagnifierPos(prev => ({ ...prev, show: false })); };
  const handleCloseupClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!closeupSrc) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pxX = Math.floor(((e.clientX - rect.left) / rect.width) * 400);
    const pxY = Math.floor(((e.clientY - rect.top) / rect.height) * 400);
    const imgObj = new Image(); imgObj.src = closeupSrc;
    imgObj.onload = () => {
      const offscreenCanvas = document.createElement('canvas'); offscreenCanvas.width = 400; offscreenCanvas.height = 400;
      const oCtx = offscreenCanvas.getContext('2d'); if (!oCtx) return;
      oCtx.drawImage(imgObj, 0, 0, 400, 400);
      const pixelData = oCtx.getImageData(Math.max(0, Math.min(399, pxX)), Math.max(0, Math.min(399, pxY)), 1, 1).data;
      const hex = '#' + [pixelData[0], pixelData[1], pixelData[2]].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
      const name = getPreciseColorName(hex);
      const newStripe = { id: `picked-${Date.now()}`, hex, name, percent: 10, basePercent: 10, coefficient: 1.0 };
      const combined = [...stripes, newStripe];
      const totalBase = combined.reduce((acc, s) => acc + s.basePercent, 0) || 1;
      combined.forEach(s => { s.percent = Math.max(2, Math.round((s.basePercent / totalBase) * 100)); s.coefficient = 1.0; });
      const finalSum = combined.reduce((acc, s) => acc + s.percent, 0);
      if (finalSum !== 100) combined[0].percent += (100 - finalSum);
      updateStripesAndSync(combined);
    };
  };

  // ---- Undo & clear ----
  const handleUndo = () => {
    if (undoHistory.length === 0) { triggerToast('没有可撤回的操作'); return; }
    const prev = undoHistory[undoHistory.length - 1];
    setColumnsData(prev);
    setStripes(prev[activeColumnIdx] || []);
    setUndoHistory(prev => prev.slice(0, -1));
  };
  const handleClearStripes = () => {
    if (columnsData.length > 0 && columnsData.some(col => col.length > 0)) {
      setUndoHistory(prev => [...prev.slice(-19), columnsData.map(col => [...col])]);
    }
    const emptyCols = Array.from({ length: wovenColumns }, () => []);
    setColumnsData(emptyCols); setStripes([]); setActiveColumnIdx(0);
  };

  // ---- Crop drag ----
  const handleCropPointerDown = (e: React.MouseEvent | React.TouchEvent, handle: string) => {
    e.stopPropagation(); e.preventDefault();
    const point = 'touches' in e ? e.touches[0] : e;
    setIsDraggingCrop(handle);
    dragStartPos.current = { clientX: point.clientX, clientY: point.clientY, initialX: cropX, initialY: cropY, initialW: cropW, initialH: cropH };
  };
  const clampAspect = (w: number, h: number): [number, number] => {
    const ar = w / Math.max(h, 1);
    if (ar < 0.25) return [Math.round(h * 0.25), h];
    if (ar > 4) return [w, Math.round(w / 4)];
    return [w, h];
  };
  const applyCropMove = (clientX: number, clientY: number) => {
    if (!isDraggingCrop || !workspaceRef.current) return;
    const rect = workspaceRef.current.getBoundingClientRect();
    const deltaXPct = ((clientX - dragStartPos.current.clientX) / rect.width) * 100;
    const deltaYPct = ((clientY - dragStartPos.current.clientY) / rect.height) * 100;
    if (isDraggingCrop === 'box') {
      let nextX = dragStartPos.current.initialX + deltaXPct, nextY = dragStartPos.current.initialY + deltaYPct;
      if (nextX < 0) nextX = 0; if (nextX + cropW > 100) nextX = 100 - cropW;
      if (nextY < 0) nextY = 0; if (nextY + cropH > 100) nextY = 100 - cropH;
      setCropX(Math.round(nextX)); setCropY(Math.round(nextY));
    } else {
      if (isDraggingCrop === 'se') {
        let nW = dragStartPos.current.initialW + deltaXPct, nH = dragStartPos.current.initialH + deltaYPct;
        if (cropX + nW > 100) nW = 100 - cropX; if (cropY + nH > 100) nH = 100 - cropY;
        const [cW, cH] = clampAspect(Math.max(8, Math.round(nW)), Math.max(8, Math.round(nH)));
        setCropW(cW); setCropH(cH);
      } else if (isDraggingCrop === 'sw') {
        let nW = dragStartPos.current.initialW - deltaXPct, nH = dragStartPos.current.initialH + deltaYPct;
        let nX = dragStartPos.current.initialX + deltaXPct;
        if (nX < 0) { nW = dragStartPos.current.initialW + dragStartPos.current.initialX; nX = 0; }
        if (cropY + nH > 100) nH = 100 - cropY;
        const [cW, cH] = clampAspect(Math.max(8, Math.round(nW)), Math.max(8, Math.round(nH)));
        setCropX(Math.max(0, Math.round(nX))); setCropW(cW); setCropH(cH);
      } else if (isDraggingCrop === 'ne') {
        let nW = dragStartPos.current.initialW + deltaXPct, nH = dragStartPos.current.initialH - deltaYPct;
        let nY = dragStartPos.current.initialY + deltaYPct;
        if (nY < 0) { nH = dragStartPos.current.initialH + dragStartPos.current.initialY; nY = 0; }
        if (cropX + nW > 100) nW = 100 - cropX;
        const [cW, cH] = clampAspect(Math.max(8, Math.round(nW)), Math.max(8, Math.round(nH)));
        setCropY(Math.max(0, Math.round(nY))); setCropW(cW); setCropH(cH);
      } else if (isDraggingCrop === 'nw') {
        let nW = dragStartPos.current.initialW - deltaXPct, nH = dragStartPos.current.initialH - deltaYPct;
        let nX = dragStartPos.current.initialX + deltaXPct, nY = dragStartPos.current.initialY + deltaYPct;
        if (nX < 0) { nW = dragStartPos.current.initialW + dragStartPos.current.initialX; nX = 0; }
        if (nY < 0) { nH = dragStartPos.current.initialH + dragStartPos.current.initialY; nY = 0; }
        const [cW, cH] = clampAspect(Math.max(8, Math.round(nW)), Math.max(8, Math.round(nH)));
        setCropX(Math.max(0, Math.round(nX))); setCropY(Math.max(0, Math.round(nY)));
        setCropW(cW); setCropH(cH);
      }
    }
  };
  useEffect(() => {
    if (!isDraggingCrop) return;
    const onMove = (e: MouseEvent | TouchEvent) => {
      const p = 'touches' in e ? e.touches[0] : e;
      if (!p) return;
      if ('touches' in e) e.preventDefault();
      applyCropMove(p.clientX, p.clientY);
    };
    const onUp = () => setIsDraggingCrop(null);
    window.addEventListener('mousemove', onMove as EventListener);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove as EventListener, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove as EventListener);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove as EventListener);
      window.removeEventListener('touchend', onUp);
    };
  }, [isDraggingCrop, cropX, cropY, cropW, cropH]);

  // ---- Export code ----
  const getExportCodeText = () => {
    if (exportFormat === 'css') {
      return `:root {\n  /* ${paletteTitle} - CSS variables */\n${stripes.map((s, idx) => `  --color-loom-${idx}: ${s.hex}; /* ${s.name} - Proportion Ratio: ${s.percent}% */`).join('\n')}\n}`;
    } else if (exportFormat === 'tailwind') {
      return `// Tailwind config palette\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n        loom: {\n${stripes.map((s, idx) => `          '${idx}': '${s.hex}', // ${s.name} (${s.percent}%)`).join('\n')}\n        }\n      }\n    }\n  }\n}`;
    } else {
      return JSON.stringify({
        palette_meta: { title: paletteTitle, timestamp: new Date().toISOString(), app: "IrisLoom Heritage Digital Loom" },
        stripes: stripes.map(s => ({ color_name: s.name, hex_code: s.hex, weight_percent: s.percent }))
      }, null, 2);
    }
  };

  // ---- PNG Poster download ----
  const handleDownloadPngCard = () => {
    const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d');
    if (!ctx) { triggerToast('渲染画布出错'); return; }
    canvas.width = 800; canvas.height = 1200;
    const detailImg = new Image(); const detailUrl = closeupSrc;
    if (detailUrl && !detailUrl.startsWith('data:')) detailImg.crossOrigin = 'anonymous';
    let detailLoaded = false;
    const tryDrawPoster = (withImages = true) => {
      if (!detailLoaded) return;
      ctx.fillStyle = '#FAF7F2'; ctx.fillRect(0, 0, 800, 1200);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(123, 102, 55, 0.2)';
      ctx.strokeRect(30, 30, 740, 1140); ctx.strokeRect(34, 34, 732, 1132);
      
      const rainbowColors = ['#5B4A9C', '#4A90D9', '#408C91', '#8A987F', '#A9803D', '#AD4C4E', '#C5B789'];
      const barWidth = 732 / rainbowColors.length;
      rainbowColors.forEach((color, idx) => { ctx.fillStyle = color; ctx.fillRect(34 + idx * barWidth, 34, barWidth, 8); });
      
      const letters = ['I', 'R', 'I', 'S', 'L', 'O', 'O', 'M'];
      const letterColors = ['#AD4C4E', '#A9803D', '#8A987F', '#408C91', '#4A90D9', '#5B4A9C', '#C5B789', '#AD4C4E'];
      ctx.font = '900 68px Arial, Helvetica, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const letterSpacing = 4;
      const letterWidths = letters.map(l => ctx.measureText(l).width);
      const totalStringWidth = letterWidths.reduce((sum, w) => sum + w, 0) + (letters.length - 1) * letterSpacing;
      let currentX = 400 - totalStringWidth / 2;
      letters.forEach((char, charIdx) => { ctx.fillStyle = letterColors[charIdx]; ctx.fillText(char, currentX, 105); currentX += letterWidths[charIdx] + letterSpacing; });
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
      ctx.font = 'bold 9px Helvetica, sans-serif'; ctx.fillStyle = '#A9803D';
      ctx.fillText('DIGITAL ETHNIC WEAVE COLOR LOOM \u00b7 IRISVISTA HERITAGE LABS', 400, 160);
      
      ctx.fillStyle = '#FFF'; ctx.fillRect(55, 175, 340, 340);
      ctx.strokeStyle = 'rgba(123, 102, 55, 0.2)'; ctx.strokeRect(55, 175, 340, 340);
      if (withImages && detailImg.complete && detailImg.width > 0) { ctx.drawImage(detailImg, 60, 180, 330, 330); }
      else {
        ctx.save(); ctx.strokeStyle = 'rgba(123, 102, 55, 0.15)'; ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(60, 180); ctx.lineTo(390, 510); ctx.moveTo(390, 180); ctx.lineTo(60, 510); ctx.stroke();
        ctx.fillStyle = 'rgba(123, 102, 55, 0.45)'; ctx.font = 'italic 10px serif'; ctx.textAlign = 'center';
        ctx.fillText('IRISLOOM HERITAGE ANALYZER', 225, 345); ctx.restore();
      }
      ctx.fillStyle = '#FFF'; ctx.fillRect(405, 175, 340, 340); ctx.strokeRect(405, 175, 340, 340);
      const drawX = 410, drawY = 180, drawWidth = 330, drawHeight = 330;
      const totalStripePercent = stripes.reduce((sum, s) => sum + s.percent, 0) || 100;
      
      if (visualMode === 'composition') {
        let accumulatedY = 0;
        stripes.forEach(stripe => {
          const h = (stripe.percent / totalStripePercent) * drawHeight;
          ctx.fillStyle = stripe.hex; ctx.fillRect(drawX, drawY + accumulatedY, drawWidth, h);
          const r = parseInt(stripe.hex.substring(1, 3), 16) || 0, g = parseInt(stripe.hex.substring(3, 5), 16) || 0, b = parseInt(stripe.hex.substring(5, 7), 16) || 0;
          const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          if (h >= 14) { ctx.fillStyle = luminance > 150 ? '#222' : '#FFF'; ctx.font = 'bold 9px font-sans'; ctx.fillText(`\u2726 ${stripe.name} [${Math.round((stripe.percent / totalStripePercent) * 100)}%]`, drawX + 10, drawY + accumulatedY + (h / 2) + 3); ctx.fillText(stripe.hex, drawX + drawWidth - 65, drawY + accumulatedY + (h / 2) + 3); }
          accumulatedY += h;
        });
      } else {
        const colW = drawWidth / wovenColumns; const totalHeight = drawHeight;
        for (let col = 0; col < wovenColumns; col++) {
          const colX = drawX + col * colW; let drawingY = 0;
          const repeatH = totalHeight / stripeRepeats;
          const colStripes = columnsData[col] || stripes;
          const colTotalStripePercent = colStripes.reduce((sum, s) => sum + s.percent, 0) || 100;
          for (let rep = -1; rep <= stripeRepeats + 1; rep++) {
            const repStartY = drawY + rep * repeatH;
            colStripes.forEach(stripe => {
              const stripeH = (stripe.percent / colTotalStripePercent) * repeatH;
              const actualY = Math.max(drawY, Math.min(drawY + totalHeight, repStartY + drawingY));
              const actualH = Math.min(drawY + totalHeight, repStartY + drawingY + stripeH) - actualY;
              if (actualH > 0) { ctx.fillStyle = stripe.hex; ctx.fillRect(colX, actualY, colW, actualH); }
              drawingY += stripeH;
            });
            drawingY = 0;
          }
          if (col > 0) { ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(colX, drawY); ctx.lineTo(colX, drawY + totalHeight); ctx.stroke(); ctx.setLineDash([]); }
        }
      }
      ctx.textAlign = 'center'; ctx.fillStyle = '#36271D'; ctx.font = 'bold 22px "Noto Serif SC", serif';
      ctx.fillText(paletteTitle, 400, 555);
      ctx.fillStyle = '#7B6637'; ctx.font = 'normal 10px font-sans';
      ctx.fillText(`IRISLOOM DIGITAL SPECTRUM ANALYSIS \u00b7 ${new Date().toLocaleDateString()} UTC`, 400, 578);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 11px "Space Grotesk", Arial, Helvetica, sans-serif';
      ctx.fillStyle = '#36271D'; ctx.fillText('IRISLOOM SPECTRUM REPLICAS \u00b7 \u8272\u5F69\u68C0\u6D4B\u53CA\u590D\u523B\u56FE\u8C31', 400, 622);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(54, 39, 29, 0.08)'; ctx.beginPath(); ctx.moveTo(100, 636); ctx.lineTo(700, 636); ctx.stroke();
      
      const numColors = stripes.length;
      let cols = 4, colWidth2 = 170, swatchW = 14, swatchH = 12, fontSizeHex = 9, fontSizeName = 8.5;
      if (numColors <= 4) { cols = 1; colWidth2 = 600; swatchW = 40; swatchH = 30; fontSizeHex = 14; fontSizeName = 12; }
      else if (numColors <= 10) { cols = 2; colWidth2 = 300; swatchW = 32; swatchH = 24; fontSizeHex = 12; fontSizeName = 11; }
      else if (numColors <= 20) { cols = 3; colWidth2 = 200; swatchW = 26; swatchH = 20; fontSizeHex = 11; fontSizeName = 10; }
      else if (numColors <= 40) { cols = 4; colWidth2 = 150; swatchW = 22; swatchH = 16; fontSizeHex = 10; fontSizeName = 9; }
      else if (numColors <= 70) { cols = 5; colWidth2 = 120; swatchW = 18; swatchH = 14; fontSizeHex = 9; fontSizeName = 8.5; }
      else { cols = 6; colWidth2 = 100; swatchW = 16; swatchH = 12; fontSizeHex = 8.5; fontSizeName = 8; }
      const numRows = Math.ceil(numColors / cols);
      const availableHeight = 430; let rowGap = Math.max(20, Math.floor(availableHeight / Math.max(1, numRows)));
      if (numRows > 14) { fontSizeHex = 7.5; fontSizeName = 7; swatchH = Math.min(swatchH, 10); swatchW = Math.min(swatchW, 10); rowGap = Math.max(16, rowGap); }
      else if (numRows > 10) { fontSizeHex = Math.min(fontSizeHex, 8.5); fontSizeName = Math.min(fontSizeName, 8); swatchH = Math.min(swatchH, 12); swatchW = Math.min(swatchW, 12); rowGap = Math.max(18, rowGap); }
      const swatchY = 660, startX = 400 - ((cols * colWidth2) / 2) + 5;
      ctx.textAlign = 'left';
      stripes.forEach((stripe, sIdx) => {
        const colIdx = sIdx % cols, rowIdx = Math.floor(sIdx / cols);
        const chipX = startX + colIdx * colWidth2, chipY = swatchY + rowIdx * rowGap;
        if (chipY > 1095) return;
        ctx.fillStyle = stripe.hex; ctx.fillRect(chipX, chipY, swatchW, swatchH);
        ctx.lineWidth = 0.5; ctx.strokeStyle = '#36271D'; ctx.strokeRect(chipX, chipY, swatchW, swatchH);
        ctx.fillStyle = '#1C1510'; ctx.font = `bold ${fontSizeHex}px "JetBrains Mono", Courier, monospace`;
        ctx.fillText(stripe.hex, chipX + swatchW + 8, chipY + swatchH / 2 + 2);
        ctx.fillStyle = '#6E5D53'; ctx.font = `${fontSizeName}px "Noto Serif SC", serif`;
        const hexWidthEstimate = Math.ceil(7 * 0.65 * fontSizeHex);
        const nameX = chipX + swatchW + 8 + hexWidthEstimate + 10;
        let displayName = stripe.name;
        const remainingWidth = colWidth2 - (swatchW + 8 + hexWidthEstimate + 16);
        const maxCharLen = Math.floor(remainingWidth / (fontSizeName * 0.85));
        if (displayName.length > maxCharLen && maxCharLen >= 4) displayName = displayName.substring(0, Math.max(3, maxCharLen - 1)) + '..';
        ctx.fillText(displayName, nameX, chipY + swatchH / 2 + 2);
      });
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(54, 39, 29, 0.45)'; ctx.textAlign = 'center'; ctx.font = '9px font-mono';
      ctx.fillText('\u00a9 2026 IRISVISTA LABS. CO-CREATED WITH EXPERT COLOR CLASSIFICATION LOOM.', 400, 1120);
      ctx.fillText('\u6570\u636E\u5E93\u6982\u8BBA\uFF08\u5B9E\u9A8C\uFF09\u671F\u672B\u5DE5\u7A0B \u00b7 \u8367\u5149\u5C0F\u9F20\u5DE5\u4F5C\u5BA4', 400, 1140);
      
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a'); link.download = `${paletteTitle || '\u8272\u5361\u5BFC\u51FA'}.png`; link.href = dataUrl; link.click();
        triggerToast('IRISLOOM 彩虹色卡海报已生成并成功保存!');
        setExportModalOpen(false);
      } catch (err) {
        console.warn('Canvas serialization failed:', err);
        ctx.clearRect(0, 0, 800, 1200); tryDrawPoster(false);
      }
    };
    detailImg.onload = () => { detailLoaded = true; tryDrawPoster(); };
    detailImg.onerror = () => { detailLoaded = true; tryDrawPoster(); };
    if (closeupSrc) detailImg.src = closeupSrc;
    else { detailLoaded = true; tryDrawPoster(); }
  };

  const totalStripePercent = stripes.reduce((sum, s) => sum + s.percent, 0) || 100;

  // ====================================================================
  //  RENDER: Three-card accordion layout
  // ====================================================================
  const isExpanded = (step: 1 | 2 | 3) => expandedStep === step;
  const handleExpand = (step: 1 | 2 | 3) => setExpandedStep(step);

  return (
    <div className="flex flex-col min-h-screen bg-[#F6F4F0] text-iris-dark-brown selection:bg-iris-gold/30">
      
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-iris-dark-brown px-6 md:px-12 h-16 border-b border-white/5 flex items-center justify-between text-white">
        <button onClick={handleGoBack} className="flex items-center gap-2 text-xs tracking-widest uppercase text-[#B8A890] hover:text-white transition-colors">
          <ArrowLeft size={16} className="text-iris-secondary" />
          返回主页 HOME
        </button>
        <div className="flex flex-col items-center">
          <h1 className="text-base font-black font-sans tracking-[0.4em] text-white">IRISLOOM</h1>
        </div>
        <button
          onClick={() => navigate('/iris-loom-legacy')}
          className="flex items-center gap-1.5 text-[11px] tracking-wider uppercase text-[#B8A890] hover:text-white transition-colors"
        >
          <Monitor size={14} />
          切换为旧版
        </button>
      </nav>

      {/* Rainbow accent bar */}
      <div className="h-[4px] w-full fixed top-16 left-0 right-0 z-40 bg-gradient-to-r from-[#5B4A9C] via-[#4A90D9] via-[#408C91] via-[#8A987F] via-[#A9803D] via-[#AD4C4E] to-[#C5B789]" />

      {isMobile && (
        <div className="fixed top-20 left-0 right-0 z-30 px-4">
          <div className="mx-auto max-w-7xl bg-iris-dark-brown/90 text-white/80 text-[11px] px-3 py-2 rounded-b">
            手机可单指拖选裁切框。完整多列织造仍建议用电脑。
          </div>
        </div>
      )}

      {/* ===== THREE-CARD ACCORDION ===== */}
      <main className={`flex-1 px-4 py-6 max-w-7xl w-full mx-auto flex gap-3 ${isMobile ? 'flex-col mt-32 min-h-0 overflow-y-auto' : 'flex-row mt-20 h-[calc(100vh-5rem)] overflow-hidden'}`}>
        
        {/* ---- CARD 1: 裁切与提取 ---- */}
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 240, damping: 28 }}
          className={`bg-white border straight-border flex overflow-hidden ${
            isExpanded(1) ? 'flex-[6]' : isExpanded(2) ? 'flex-[0.25]' : 'flex-[0.35]'
          }`}
          style={{ borderColor: isExpanded(1) ? 'rgba(180,83,51,0.25)' : 'rgba(54,39,29,0.1)' }}
        >
          {/* Collapsed header strip */}
          {!isExpanded(1) && (
            <button
              onClick={() => handleExpand(1)}
              className="w-full h-full flex flex-col items-center justify-center gap-2 bg-stone-50 hover:bg-stone-100 transition-colors group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-full bg-iris-primary/10 flex items-center justify-center group-hover:bg-iris-primary/20 transition-colors">
                <ImagePlus size={16} className="text-iris-primary" />
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[8px] font-mono text-iris-primary font-bold tracking-widest uppercase">STEP 1</span>
                <span className="text-[10px] font-serif text-iris-dark-brown font-bold writing-vertical">裁切与提取</span>
              </div>
            </button>
          )}

          {/* Expanded content */}
          {isExpanded(1) && (
            <div className="w-full p-6 md:p-8 flex flex-col gap-5 overflow-y-auto">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9px] font-mono text-iris-primary font-bold tracking-widest uppercase block mb-1">STEP 1</span>
                  <h2 className="text-xl font-serif font-bold text-iris-dark-brown">裁切与提取</h2>
                </div>
                <button
                  onClick={() => handleExpand(2)}
                  className="px-3 py-1.5 bg-iris-dark-brown text-white text-[10px] font-bold tracking-wider uppercase flex items-center gap-1.5 hover:bg-iris-gold transition-colors"
                >
                  下一步 <ArrowRight size={12} />
                </button>
              </div>

              {/* Mode Switcher */}
              <div className="flex border-b border-stone-100 pb-4">
                <div className="grid grid-cols-2 gap-1 w-full">
                  <button onClick={() => handleModeSwitch('demo')} className={`py-2.5 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-1.5 ${mode === 'demo' ? 'bg-iris-dark-brown text-white shadow-sm' : 'bg-stone-50 text-stone-500 hover:bg-stone-100'}`}>
                    <Sparkle size={12} /> 练习模式
                  </button>
                  <button onClick={() => handleModeSwitch('volunteer')} className={`py-2.5 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-1.5 ${mode === 'volunteer' ? 'bg-iris-primary text-white shadow-sm' : 'bg-stone-50 text-stone-500 hover:bg-stone-100'}`}>
                    <Palette size={12} /> 志愿分析
                  </button>
                </div>
              </div>

              {/* Demo Mode */}
              {mode === 'demo' && (
                <div className="space-y-3">
                  <span className="text-[9px] text-stone-400 bg-stone-100 px-2 py-1 tracking-wider">练习样例</span>
                  <button onClick={() => { setImageSrc(DEMO_SAMPLE.url); setPaletteTitle(DEMO_SAMPLE.name + '提取色卡'); }}
                    className={`w-full p-2 border text-left flex flex-col gap-1 hover:border-iris-brand transition-all bg-stone-50 group hover:bg-stone-100/50 ${imageSrc === DEMO_SAMPLE.url ? 'border-iris-brand ring-1 ring-iris-brand/30 bg-stone-100/30' : 'border-iris-secondary/25'}`}>
                    <span className="text-[9px] font-bold tracking-wide truncate block text-iris-dark-brown/70 group-hover:text-iris-brand">{DEMO_SAMPLE.name}</span>
                    <div className="h-16 w-full overflow-hidden border border-black/5 bg-stone-200">
                      <img src={DEMO_SAMPLE.url} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                    </div>
                  </button>
                  <p className="text-[10px] text-stone-400 text-center">练习样例仅用于体验功能，不支持上传提交</p>
                </div>
              )}

              {/* Volunteer Mode */}
              {mode === 'volunteer' && (
                <div className="space-y-3">
                  <span className="text-[9px] text-iris-primary bg-iris-primary/10 px-2 py-1 tracking-wider">
                    {volunteerImages.filter(img => img.crop_w != null && img.crop_h != null).length} 张已裁切 / {volunteerImages.length} 张待处理
                  </span>
                  {volunteerLoading ? (
                    <div className="flex items-center justify-center py-8 text-stone-400 text-xs"><Loader2 size={16} className="animate-spin mr-2" />加载中...</div>
                  ) : volunteerImages.length === 0 ? (
                    <div className="text-center py-8 text-stone-400 text-xs"><Palette size={24} className="mx-auto mb-2 text-stone-300" /><p>暂无色卡待补充的图像</p></div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 max-h-[140px] overflow-y-auto pr-1">
                      {volunteerImages.map(img => (
                        <button key={img.image_id} onClick={() => handleSelectVolunteerImage(img)}
                          className={`p-1.5 border text-left flex flex-col gap-1 hover:border-iris-primary transition-all bg-stone-50 group ${volunteerImageId === img.image_id ? 'border-iris-primary ring-1 ring-iris-primary/30 bg-iris-primary/5' : 'border-iris-secondary/20'}`}
                          title={img.description || img.title || ''}>
                          <span className="text-[8px] font-bold tracking-wide truncate block text-iris-dark-brown/60">{img.title || `图像 #${img.image_id}`}</span>
                          <div className="h-10 w-full overflow-hidden border border-black/5 bg-stone-200">
                            <img src={img.thumbnail_url || img.image_url} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" loading="lazy" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {volunteerImageId && <p className="text-[10px] text-iris-primary text-center">已选择图像 #{volunteerImageId}，请在下方调整裁切区域后提取色卡</p>}
                </div>
              )}

              {/* File input */}
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />

              {/* Crop workspace */}
              <div className={`relative h-[350px] w-full bg-[#1C1A17] flex items-center justify-center overflow-hidden border transition-colors ${dragActive ? 'border-iris-gold border-2 bg-[#2a2418]' : 'border-iris-secondary/15'} ${!imageSrc ? 'cursor-pointer' : ''}`}
                onClick={() => { if (!imageSrc) fileInputRef.current?.click(); }}
                onDragOver={handleDragOver} onDragEnter={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
                {imageSrc ? (
                  <div ref={workspaceRef} className="relative select-none">
                    <img src={imageSrc} alt="Source" className="max-h-[350px] max-w-full w-auto h-auto block select-none pointer-events-none opacity-80" />
                    <div style={{ left: `${cropX}%`, top: `${cropY}%`, width: `${cropW}%`, height: `${cropH}%` }}
                      onMouseDown={(e) => handleCropPointerDown(e, 'box')}
                      onTouchStart={(e) => handleCropPointerDown(e, 'box')}
                      className="absolute border-2 border-dashed border-iris-gold bg-iris-gold/10 flex items-center justify-center cursor-move z-10">
                      <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-30 pointer-events-none">
                        {Array.from({ length: 9 }).map((_, i) => <div key={i} className="border border-white/60" />)}
                      </div>
                      <div className="absolute top-2 left-2 bg-iris-gold text-white text-[8px] font-mono px-1.5 py-0.5 pointer-events-none uppercase tracking-widest font-bold shadow-sm">裁切区域 ({cropW}×{cropH}%)</div>
                      {['nw', 'ne', 'sw', 'se'].map(corner => (
                        <div key={corner}
                          onMouseDown={(e) => { e.stopPropagation(); handleCropPointerDown(e, corner); }}
                          onTouchStart={(e) => { e.stopPropagation(); handleCropPointerDown(e, corner); }}
                          className={`absolute w-3.5 h-3.5 bg-white border border-iris-gold shadow-md hover:bg-iris-gold transition-colors ${
                            corner === 'nw' ? '-top-1.5 -left-1.5 cursor-nw-resize' :
                            corner === 'ne' ? '-top-1.5 -right-1.5 cursor-ne-resize' :
                            corner === 'sw' ? '-bottom-1.5 -left-1.5 cursor-sw-resize' :
                            '-bottom-1.5 -right-1.5 cursor-se-resize'
                          }`} />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center gap-3 p-8 text-neutral-400 pointer-events-none">
                    <Upload size={36} className="text-neutral-500 animate-pulse" />
                    <p className="text-xs tracking-wider">点击此处或拖拽图片上传</p>
                  </div>
                )}
              </div>
              <p className="text-[10px] text-iris-dark-brown/50 uppercase tracking-widest text-center leading-relaxed">拖拽移动区域，四角锚点缩放</p>
            </div>
          )}
        </motion.div>

        {/* ---- CARD 2: 色卡复刻 ---- */}
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 240, damping: 28 }}
          className={`bg-white border straight-border flex overflow-hidden ${
            isExpanded(2) ? 'flex-[6]' : isExpanded(1) ? 'flex-[0.25]' : 'flex-[0.35]'
          }`}
          style={{ borderColor: isExpanded(2) ? 'rgba(180,83,51,0.25)' : 'rgba(54,39,29,0.1)' }}
        >
          {!isExpanded(2) && (
            <button onClick={() => handleExpand(2)} className="w-full h-full flex flex-col items-center justify-center gap-2 bg-stone-50 hover:bg-stone-100 transition-colors group cursor-pointer">
              <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center group-hover:bg-amber-200 transition-colors">
                <Palette size={16} className="text-amber-800" />
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[8px] font-mono text-amber-800 font-bold tracking-widest uppercase">STEP 2</span>
                <span className="text-[10px] font-serif text-iris-dark-brown font-bold writing-vertical">色卡复刻</span>
              </div>
            </button>
          )}

          {isExpanded(2) && (
            <div className="w-full p-5 md:p-6 flex flex-col gap-4 overflow-y-auto">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9px] font-mono text-amber-800 font-bold tracking-widest uppercase block mb-1">STEP 2</span>
                  <h2 className="text-xl font-serif font-bold text-iris-dark-brown">色卡复刻</h2>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleExpand(1)} className="px-3 py-1.5 bg-stone-100 text-stone-600 text-[10px] font-bold tracking-wider uppercase flex items-center gap-1.5 hover:bg-stone-200 transition-colors">
                    <ArrowLeft size={12} /> 返回
                  </button>
                  <button onClick={() => handleExpand(3)} className="px-3 py-1.5 bg-iris-dark-brown text-white text-[10px] font-bold tracking-wider uppercase flex items-center gap-1.5 hover:bg-iris-gold transition-colors">
                    下一步 <ArrowRight size={12} />
                  </button>
                </div>
              </div>

              {/* Title input */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold tracking-widest text-[#B35433] uppercase">色卡主题标题</label>
                <input type="text" value={paletteTitle} onChange={(e) => setPaletteTitle(e.target.value)} maxLength={30}
                  className="w-full px-3 py-2 border border-iris-secondary/30 straight-border text-xs focus:outline-none focus:border-iris-primary font-serif" />
              </div>

              {/* Visual Mode Switch */}
              <div className="grid grid-cols-3 gap-1 border border-iris-secondary/20 p-1 bg-stone-50">
                <button onClick={() => setVisualMode('composition')} className={`py-2 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center ${visualMode === 'composition' ? 'bg-iris-dark-brown text-white shadow-sm' : 'hover:bg-stone-200/50 text-iris-dark-brown/70'}`}>Composition</button>
                <button onClick={() => setVisualMode('digitized')} className={`py-2 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center ${visualMode === 'digitized' ? 'bg-iris-dark-brown text-white shadow-sm' : 'hover:bg-stone-200/50 text-[#B35433] font-bold'}`}>Digitized</button>
                <button onClick={() => {
                  if (columnsData.length > 0 && columnsData.some(col => col.length > 0)) setUndoHistory(prev => [...prev.slice(-19), columnsData.map(col => [...col])]);
                  setVisualMode('from_zero'); setColumnsData(Array.from({ length: wovenColumns }, () => [])); setStripes([]); setActiveColumnIdx(0);
                }} className={`py-2 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center ${visualMode === 'from_zero' ? 'bg-teal-800 text-white shadow-sm' : 'hover:bg-stone-200/50 text-teal-700 font-bold'}`}>From Zero</button>
              </div>

              {/* Dual Preview — 横向并排：参考原图左 / 色卡右 */}
              {(() => {
                const panelClass = 'flex flex-col gap-1.5 flex-1 min-w-0';
                const renderRefPanel = () => (
                  <div className={panelClass}>
                    <span className="text-[9px] font-mono text-iris-dark-brown/40 uppercase font-bold tracking-wider">{visualMode === 'from_zero' ? '特写预览' : '参考原图'}</span>
                    <div className="flex-1 border border-iris-secondary/15 bg-[#1C1A17] flex items-center justify-center overflow-hidden relative min-h-0">
                      {closeupSrc ? (
                        <>
                          <img src={closeupSrc} alt="ref"
                            onClick={visualMode === 'from_zero' ? handleCloseupClick : undefined}
                            onMouseMove={visualMode === 'from_zero' ? handleMagnifierMove : undefined}
                            onMouseLeave={visualMode === 'from_zero' ? handleMagnifierLeave : undefined}
                            className={`w-full h-full transition-all ${visualMode === 'from_zero' ? 'object-contain cursor-crosshair hover:ring-2 hover:ring-iris-primary/40' : 'object-contain'}`}
                            style={{ transform: `rotate(${rotationAngle}deg)`, filter: imageFilterStyle }} />
                          {/* Magnifier */}
                          <AnimatePresence>
                            {visualMode === 'from_zero' && magnifierPos.show && (
                              <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.15 }}
                                className="absolute pointer-events-none z-50" style={{ left: magnifierPos.x + 20, top: magnifierPos.y - 50 }}>
                                <div className="relative">
                                  <div className="w-[72px] h-[72px] rounded-full border-2 border-white/80 shadow-lg overflow-hidden"
                                    style={{ backgroundColor: magnifierPos.pixelHex, backgroundImage: closeupSrc ? `url(${closeupSrc})` : undefined,
                                      backgroundSize: '400px 400px',
                                      backgroundPosition: `${-(magnifierPos.x / (magnifierPos.refW || 300)) * 400 + 36}px ${-(magnifierPos.y / (magnifierPos.refH || 300)) * 400 + 36}px` }} />
                                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <div className="w-[18px] h-[0.5px] bg-white/70" /><div className="absolute w-[0.5px] h-[18px] bg-white/70" />
                                  </div>
                                  <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 bg-[#36271D]/90 text-white text-[9px] font-mono font-bold rounded shadow-md">{magnifierPos.pixelHex}</div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                          {visualMode !== 'from_zero' && (
                            <div className="absolute bottom-1 right-1 z-20 cursor-grab active:cursor-grabbing select-none group"
                              title={`拖动调整角度 (${Math.round(rotationAngle * 10) / 10}°)`}
                              onPointerDown={(e) => {
                                e.preventDefault(); const startX = e.clientX; const startRotation = rotationAngle;
                                const onMove = (moveE: PointerEvent) => {
                                  const deltaX = moveE.clientX - startX;
                                  let newRotation = startRotation + deltaX * 0.4;
                                  if (Math.abs(newRotation) < 2.5) newRotation = 0;
                                  newRotation = Math.max(-30, Math.min(30, newRotation));
                                  setRotationAngle(newRotation);
                                };
                                const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); if (closeupSrc && (visualMode === 'composition' || visualMode === 'digitized')) extractColorsFromDetail(closeupSrc); };
                                window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
                              }}>
                              <div className="w-6 h-6 rounded-full bg-iris-primary/70 border border-white/50 flex items-center justify-center shadow-md hover:bg-iris-primary transition-colors"><RotateCw size={12} className="text-white" /></div>
                              <div className="absolute bottom-full right-0 mb-1 px-1.5 py-0.5 bg-[#36271D]/90 text-white text-[9px] font-mono rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">{Math.round(rotationAngle * 10) / 10}°</div>
                            </div>
                          )}
                        </>
                      ) : (<div className="p-4 text-center text-[10px] text-stone-400">生成中...</div>)}
                    </div>
                  </div>
                );
                const renderSamplePanel = () => (
                  <div className={panelClass}>
                    <span className="text-[9px] font-mono text-[#B35433] uppercase font-bold tracking-wider">{visualMode === 'composition' ? '色彩构成概括' : '数字化精细采样'}</span>
                    <div className="flex-1 border border-[#36271D]/15 bg-stone-100 flex overflow-hidden relative min-h-0">
                      {stripes.length === 0 ? (
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-xs text-stone-400 bg-stone-50/50">
                          <Palette size={24} className="text-stone-300 stroke-[1.5] mb-2" />
                          <p className="font-serif italic text-iris-dark-brown/60">当前色卡序列为空</p>
                          <p className="text-[10px] text-stone-400/80 mt-1">请点击左侧特写图上的任意位置精准吸色</p>
                        </div>
                      ) : visualMode === 'composition' ? (
                        <div className="w-full h-full flex flex-col" style={{ filter: imageFilterStyle }}>
                          {stripes.map(st => (
                            <div key={st.id} style={{ height: `${(st.percent / totalStripePercent) * 100}%`, backgroundColor: st.hex }}
                              className="w-full transition-all group/bar relative flex items-center justify-between px-3">
                              <span className="text-[9px] font-bold font-sans text-white drop-shadow-md z-10 select-none hidden group-hover/bar:block uppercase">{st.name} {Math.round((st.percent / totalStripePercent) * 100)}%</span>
                              <span className="text-[8px] font-mono text-white/90 drop-shadow-md z-10 select-none hidden group-hover/bar:block">{st.hex}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="w-full h-full flex bg-[#F9F6F0]" style={{ filter: imageFilterStyle }}>
                          {Array.from({ length: wovenColumns }).map((_, colIdx) => {
                            const colStripes = columnsData[colIdx] || stripes;
                            const colTotalStripePercent = colStripes.reduce((sum, s) => sum + s.percent, 0) || 100;
                            return (
                              <div key={colIdx} style={{ width: `${100 / wovenColumns}%` }} className="h-full flex flex-col transition-all relative">
                                {Array.from({ length: stripeRepeats }).map((_, repIdx) => (
                                  <React.Fragment key={repIdx}>
                                    {colStripes.map(stripe => (
                                      <div key={`${repIdx}-${stripe.id}`}
                                        style={{ height: `${((stripe.percent / colTotalStripePercent) * 100) / stripeRepeats}%`, backgroundColor: stripe.hex }}
                                        className="w-full relative shadow-[inset_0_-0.5px_0_rgba(0,0,0,0.1)] transition-colors group/woven">
                                        <div className="absolute inset-0 opacity-0 hover:opacity-100 bg-black/10 transition-opacity flex items-center justify-center pointer-events-none">
                                          <span className="text-[7px] text-white font-mono scale-90">{stripe.hex}</span>
                                        </div>
                                      </div>
                                    ))}
                                  </React.Fragment>
                                ))}
                                {colIdx > 0 && <div className="absolute top-0 bottom-0 left-0 w-[1.5px] border-l border-dashed border-white/40 z-20" />}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
                return (
                  <div className="flex gap-3 h-[260px]">
                    {renderRefPanel()}
                    {renderSamplePanel()}
                  </div>
                );
              })()}

              {/* Digitized config */}
              {visualMode === 'digitized' && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-amber-50/40 p-4 border border-amber-900/10 flex flex-col gap-3">
                  <span className="text-[10px] font-bold text-iris-gold tracking-widest uppercase flex items-center gap-1"><Sparkle size={12} />数字化色卡配置</span>
                  <div className="flex flex-col gap-1 w-full">
                    <label className="text-[9px] font-bold text-iris-dark-brown/65">色彩并列列数</label>
                    <div className="grid grid-cols-3 gap-1">
                      {([1, 2, 3] as const).map(colsCount => (
                        <button key={colsCount} onClick={() => setWovenColumns(colsCount)}
                          className={`py-1 text-xs font-mono font-bold transition-all ${wovenColumns === colsCount ? 'bg-iris-gold text-white' : 'bg-white border border-stone-200 hover:bg-stone-50'}`}>{colsCount} 列</button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center text-[9px] font-bold text-iris-dark-brown/65"><span>循环次数</span><span className="font-mono">{stripeRepeats} 组循环</span></div>
                    <input type="range" min="1" max="8" value={stripeRepeats} onChange={(e) => setStripeRepeats(parseInt(e.target.value))} className="accent-iris-gold h-1 cursor-ew-resize bg-stone-200" />
                  </div>
                </motion.div>
              )}

              {/* From Zero config */}
              {visualMode === 'from_zero' && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-teal-50/40 p-4 border border-teal-900/10 flex flex-col gap-3">
                  <div className="flex justify-between items-center -mx-4 -mt-4 px-4 py-2.5 border-b border-teal-900/10">
                    <span className="text-[10px] font-bold text-teal-800 tracking-widest uppercase flex items-center gap-1.5"><Sparkles size={12} className="text-teal-600" />FROM ZERO</span>
                    <div className="flex items-center gap-1.5">
                      <button onClick={handleUndo} className="p-1 rounded text-stone-500 hover:text-stone-700 hover:bg-stone-100 transition-colors" title="撤回"><Undo2 size={14} /></button>
                      <button onClick={handleClearStripes} className="p-1 rounded text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors" title="清空当前列"><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 w-full">
                    <label className="text-[9px] font-bold text-teal-800">色彩排布列数</label>
                    <div className="grid grid-cols-3 gap-1">
                      {([1, 2, 3] as const).map(colsCount => (
                        <button key={colsCount} onClick={() => setWovenColumns(colsCount)}
                          className={`py-1 text-xs font-mono font-bold transition-all ${wovenColumns === colsCount ? 'bg-teal-800 text-white' : 'bg-white border border-stone-200 hover:bg-stone-50 text-stone-600'}`}>{colsCount} 列</button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center text-[9px] font-bold text-teal-800"><span>循环组数</span><span className="font-mono text-teal-800">{stripeRepeats} 次循环</span></div>
                    <input type="range" min="1" max="8" value={stripeRepeats} onChange={(e) => setStripeRepeats(parseInt(e.target.value))} className="accent-teal-700 h-1 cursor-ew-resize bg-stone-200" />
                  </div>
                  {wovenColumns > 1 && (
                    <div className="grid grid-cols-3 gap-1 pt-2 border-t border-teal-900/10">
                      {columnsData.map((_, idx) => (
                        <button key={idx} onClick={() => { setActiveColumnIdx(idx); setStripes(columnsData[idx] || []); }}
                          className={`py-2 text-[11px] font-mono font-bold transition-all ${activeColumnIdx === idx ? 'bg-teal-800 text-white' : 'bg-white border border-stone-200 hover:bg-stone-50 text-stone-600'}`}>{['左', '中', '右'][idx]}</button>
                      ))}
                      <span className="col-span-3 text-[9px] text-stone-400 text-right mt-0.5">{stripes.length} 个色块</span>
                    </div>
                  )}
                </motion.div>
              )}

              {/* Image adjustment sliders (all modes) */}
              <div className="bg-stone-50/70 border border-stone-200/60 p-3.5 flex flex-col gap-3">
                <div className="flex items-center gap-1.5">
                  <Sliders size={12} className="text-iris-dark-brown/60" />
                  <span className="text-[10px] font-bold text-iris-dark-brown/70 tracking-wider uppercase">图像调节</span>
                  <span className="ml-auto text-[9px] text-stone-400 font-mono">
                    {imageBrightness !== 100 || imageContrast !== 100 || imageHue !== 0 ? '已调节' : '原始'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[9px] font-bold text-iris-dark-brown/55"><span>亮度</span><span className="font-mono">{imageBrightness}%</span></div>
                    <input type="range" min="50" max="150" value={imageBrightness} onChange={(e) => setImageBrightness(parseInt(e.target.value))} className="accent-iris-gold h-1 cursor-ew-resize bg-stone-200" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[9px] font-bold text-iris-dark-brown/55"><span>对比度</span><span className="font-mono">{imageContrast}%</span></div>
                    <input type="range" min="50" max="150" value={imageContrast} onChange={(e) => setImageContrast(parseInt(e.target.value))} className="accent-iris-gold h-1 cursor-ew-resize bg-stone-200" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[9px] font-bold text-iris-dark-brown/55"><span>色相</span><span className="font-mono">{imageHue > 180 ? imageHue - 360 : imageHue}°</span></div>
                    <input type="range" min="-180" max="180" value={imageHue} onChange={(e) => setImageHue(parseInt(e.target.value))} className="accent-iris-gold h-1 cursor-ew-resize bg-stone-200" />
                  </div>
                </div>
              </div>

              {/* Generalize slider (non-from-zero modes) */}
              {visualMode !== 'from_zero' && (
                <div className="bg-[#FAF9F6] border border-stone-200/60 p-3.5 flex flex-col gap-2">
                  <div className="flex justify-between items-center text-xs font-bold text-iris-dark-brown/95">
                    <span className="flex items-center gap-1.5"><Sliders size={13} className="text-iris-secondary" /><span>概括度</span></span>
                    <span className="font-mono text-iris-secondary text-xs">{generalizeLevel}%</span>
                  </div>
                  <input type="range" min="0" max="100" value={generalizeLevel} onChange={(e) => setGeneralizeLevel(parseInt(e.target.value))} className="accent-iris-secondary h-1 cursor-ew-resize bg-stone-200 w-full" />
                </div>
              )}

              {/* Color Adjuster Desk */}
              <div className="border-t border-iris-secondary/15 pt-5 flex flex-col gap-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-xs font-bold tracking-wider uppercase text-iris-dark-brown">{visualMode === 'composition' ? '色彩构成比例微调' : visualMode === 'from_zero' ? '色彩宽度校准' : '色卡配比'}</h3>
                  <button onClick={handleAddStripe} className="px-2 py-1 bg-iris-secondary/10 hover:bg-iris-secondary/20 transition-colors border border-iris-secondary/20 text-[9px] font-bold uppercase tracking-widest flex items-center gap-1"><Plus size={12} /> 添加色块</button>
                </div>

                {/* Column selector for multi-column */}
                {visualMode !== 'composition' && wovenColumns > 1 && (
                  <div className="flex bg-stone-100 p-1 border border-stone-200 justify-between items-center shadow-inner">
                    <span className="text-[10px] font-bold text-iris-dark-brown/70 ml-2 tracking-wide uppercase flex items-center gap-1.5 font-mono"><span className="w-1.5 h-1.5 bg-[#7B6637] rounded-full animate-pulse" />当前编辑</span>
                    <div className="flex bg-white shadow-sm border border-stone-200">
                      {Array.from({ length: wovenColumns }).map((_, colIdx) => {
                        const label = wovenColumns === 3 ? (colIdx === 0 ? "左" : colIdx === 1 ? "中" : "右") : (colIdx === 0 ? "左" : "右");
                        return (
                          <button key={colIdx} onClick={() => { setActiveColumnIdx(colIdx); if (columnsData[colIdx]) setStripes(columnsData[colIdx]); }}
                            className={`px-3 py-1 text-xs font-bold transition-all ${colIdx === activeColumnIdx ? 'bg-amber-800 text-white shadow-md' : 'text-stone-600 hover:bg-stone-50'}`}>{label}</button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Swatches Grid + Detail Card */}
                <div className="flex flex-col gap-4">
                  {stripes.length === 0 ? (
                    <div className="text-center py-6 text-xs text-stone-400 font-serif italic">无色块，请点击左上图提取或点击右上角添加。</div>
                  ) : (() => {
                    const activeStripeId = selectedStripeId || stripes[0]?.id || null;
                    const activeIndex = stripes.findIndex(s => s.id === activeStripeId);
                    const activeStripe = stripes[activeIndex];
                    return (
                      <div className="flex gap-4 animate-fade-in">
                        {/* Swatches Grid — 左侧自适应 */}
                        <div className="flex-1 min-w-0">
                          <div className="grid gap-0.5 border border-stone-200 p-1.5 bg-stone-50/40" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(32px, 1fr))' }}>
                          {stripes.map(stripe => {
                            const isActive = stripe.id === activeStripeId;
                            const r = parseInt(stripe.hex.substring(1, 3), 16) || 0, g = parseInt(stripe.hex.substring(3, 5), 16) || 0, b = parseInt(stripe.hex.substring(5, 7), 16) || 0;
                            const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                            const textCol = luminance > 145 ? 'text-neutral-900 border-neutral-300' : 'text-white border-white/20';
                            const isBrushTarget = brushSourceId && brushSourceId !== stripe.id;
                            return (
                              <button key={stripe.id} onClick={() => {
                                if (brushSourceId && brushSourceId !== stripe.id) {
                                  const source = stripes.find(s => s.id === brushSourceId);
                                  if (source) {
                                    const targetIdx = stripes.findIndex(s => s.id === stripe.id);
                                    if (targetIdx >= 0) { handleStripeColorChange(targetIdx, source.hex); handleStripeNameChange(targetIdx, source.name); }
                                  }
                                  setBrushSourceId(null);
                                } else { setSelectedStripeId(stripe.id); }
                              }}
                              className={`relative aspect-square flex items-center justify-center border cursor-pointer select-none transition-all ${
                                isActive ? 'ring-2 ring-iris-primary ring-offset-1 border-transparent scale-105 shadow-md z-10' :
                                isBrushTarget ? 'border-iris-primary/60 hover:ring-2 hover:ring-iris-primary/40 animate-pulse' :
                                'border-stone-200/60 hover:scale-102 hover:shadow-sm'
                              }`} style={{ backgroundColor: stripe.hex }}>
                                <span className={`text-[9px] font-bold font-mono px-1 py-0.5 rounded backdrop-blur-[1px] bg-black/10 shadow-sm ${textCol}`}>{Math.round((stripe.percent / totalStripePercent) * 100)}%</span>
                                {isBrushTarget && <div className="absolute -top-1 -right-1 w-4 h-4 bg-iris-primary rounded-full flex items-center justify-center shadow-sm"><Paintbrush size={8} className="text-white" /></div>}
                              </button>
                            );
                          })}
                        </div>
                        </div>

                        {/* Selected Swatch Detail Card — 右侧固定宽 */}
                        {activeStripe && (
                          <div className="bg-[#FAF9F6] p-4 border border-iris-secondary/15 flex flex-col gap-3 shadow-sm w-56 shrink-0">
                            <div className="flex justify-between items-start gap-4">
                              <div className="flex items-center gap-3">
                                <div className="relative w-12 h-12 border border-black/15 group shadow-sm shrink-0 cursor-pointer" style={{ backgroundColor: activeStripe.hex }}>
                                  <input type="color" value={activeStripe.hex} onChange={(e) => handleStripeColorChange(activeIndex, e.target.value)} className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" />
                                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[8px] font-sans font-bold text-white leading-none text-center pointer-events-none p-0.5">选色</div>
                                </div>
                                <div className="flex flex-col gap-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[8px] font-mono text-[#7B6637] font-bold tracking-widest uppercase">名称</span>
                                    <span className="text-[9px] font-mono text-stone-400 bg-stone-100 px-1 py-0.2">{activeStripe.hex}</span>
                                  </div>
                                  <input type="text" value={activeStripe.name} onChange={(e) => handleStripeNameChange(activeIndex, e.target.value)} placeholder="色彩名称"
                                    className="text-sm font-serif font-bold text-iris-dark-brown bg-transparent border-b border-dashed border-iris-secondary/40 outline-none focus:border-iris-primary pb-0.5 w-full" />
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-2">
                                <button onClick={() => { setBrushSourceId(brushSourceId === activeStripe.id ? null : activeStripe.id); }}
                                  className={`p-2 border transition-all shadow-sm rounded-full ${brushSourceId === activeStripe.id ? 'text-white bg-iris-primary border-iris-primary' : 'text-iris-primary hover:text-white hover:bg-iris-primary border-iris-primary/30 bg-iris-primary/5'}`}
                                  title={brushSourceId === activeStripe.id ? '取消格式刷' : '设为格式刷'}><Paintbrush size={14} /></button>
                                <button onClick={() => { handleDeleteStripe(activeStripe.id); setSelectedStripeId(null); setBrushSourceId(null); }}
                                  className="p-2 text-red-700 hover:text-white hover:bg-red-700 border border-red-200 bg-red-50/50 transition-all shadow-sm rounded-full" title="删除"><Trash2 size={14} /></button>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 bg-white p-2.5 border border-stone-200/60 shadow-inner">
                              <span className="text-[9px] text-iris-dark-brown font-mono font-bold uppercase tracking-wider shrink-0">占比系数</span>
                              <input type="range" min="0" max="200" value={Math.round((activeStripe.coefficient ?? 1.0) * 100)}
                                onChange={(e) => handleStripeCoefficientChange(activeIndex, parseInt(e.target.value))} className="flex-1 accent-iris-primary h-1 cursor-ew-resize bg-stone-200" />
                              <span className="text-xs font-mono font-bold text-[#b35433] w-12 text-right shrink-0">{Math.round((activeStripe.coefficient ?? 1.0) * 100)}%</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </motion.div>

        {/* ---- CARD 3: 导出 ---- */}
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 240, damping: 28 }}
          className={`bg-white border straight-border shadow-sm flex overflow-hidden ${
            isExpanded(3) ? 'flex-[6]' : 'flex-[0.35]'
          }`}
          style={{ borderColor: isExpanded(3) ? 'rgba(180,83,51,0.25)' : 'rgba(54,39,29,0.1)' }}
        >
          {!isExpanded(3) && (
            <button onClick={() => handleExpand(3)} className="w-full h-full flex flex-col items-center justify-center gap-2 bg-stone-50 hover:bg-stone-100 transition-colors group cursor-pointer">
              <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center group-hover:bg-emerald-200 transition-colors">
                <FileDown size={16} className="text-emerald-700" />
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[8px] font-mono text-emerald-700 font-bold tracking-widest uppercase">STEP 3</span>
                <span className="text-[10px] font-serif text-iris-dark-brown font-bold writing-vertical">导出</span>
              </div>
            </button>
          )}

          {isExpanded(3) && (
            <div className="w-full p-6 md:p-8 flex flex-col items-center justify-center gap-8">
              <div className="text-center">
                <span className="text-[9px] font-mono text-emerald-700 font-bold tracking-widest uppercase block mb-1">STEP 3</span>
                <h2 className="text-xl font-serif font-bold text-iris-dark-brown">导出</h2>
                <p className="text-[10px] text-stone-400 mt-1 tracking-wider">选择你需要的导出方式</p>
              </div>

              <div className="flex items-center justify-end w-full mb-2">
                <span className="text-[10px] text-stone-400 tracking-wider">{stripes.length} 个色块已就绪</span>
              </div>

              {/* Three export action blocks — horizontal bar style */}
              <div className="w-full flex flex-col gap-3">
                {/* 一键上传 */}
                <button
                  onClick={() => {
                    if (stripes.length === 0) { triggerToast('请先提取色卡'); return; }
                    if (!user) { triggerToast('游客无法写入公共库。请下载海报，或登录后再上传。'); return; }
                    setSubmissionOpen(true);
                  }}
                  disabled={stripes.length === 0}
                  className="group flex items-center gap-4 px-5 py-4 bg-gradient-to-r from-iris-primary/5 to-transparent border border-iris-primary/15 hover:border-iris-primary hover:bg-iris-primary/5 transition-all disabled:opacity-30 disabled:cursor-not-allowed text-left"
                >
                  <div className="w-10 h-10 shrink-0 bg-iris-primary/10 group-hover:bg-iris-primary/20 flex items-center justify-center transition-colors">
                    <Upload size={20} className="text-iris-primary" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm font-serif font-bold text-iris-dark-brown group-hover:text-iris-primary transition-colors">一键上传</span>
                    <span className="block text-[10px] text-stone-400 mt-0.5 leading-snug">{user ? '提交色卡至数据库，永久保存并分享' : '游客请改用下载海报；登录后才能写入公共库'}</span>
                  </div>
                  <div className="ml-auto shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <ArrowRight size={16} className="text-iris-primary" />
                  </div>
                </button>

                {/* 下载海报 */}
                <button
                  onClick={() => {
                    if (stripes.length === 0) { triggerToast('请先提取色卡'); return; }
                    handleDownloadPngCard();
                  }}
                  disabled={stripes.length === 0}
                  className="group flex items-center gap-4 px-5 py-4 bg-gradient-to-r from-amber-50 to-transparent border border-amber-200 hover:border-amber-400 hover:bg-amber-50/60 transition-all disabled:opacity-30 disabled:cursor-not-allowed text-left"
                >
                  <div className="w-10 h-10 shrink-0 bg-amber-100 group-hover:bg-amber-200 flex items-center justify-center transition-colors">
                    <Download size={20} className="text-amber-700" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm font-serif font-bold text-iris-dark-brown group-hover:text-amber-800 transition-colors">下载海报</span>
                    <span className="block text-[10px] text-stone-400 mt-0.5 leading-snug">生成高清PNG色卡海报，含彩虹织物色带</span>
                  </div>
                  <div className="ml-auto shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <ArrowRight size={16} className="text-amber-700" />
                  </div>
                </button>

                {/* 配方导出 */}
                <button
                  onClick={() => {
                    if (stripes.length === 0) { triggerToast('请先提取色卡'); return; }
                    setExportInitialTab('css');
                    setExportModalOpen(true);
                  }}
                  disabled={stripes.length === 0}
                  className="group flex items-center gap-4 px-5 py-4 bg-gradient-to-r from-emerald-50 to-transparent border border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50/60 transition-all disabled:opacity-30 disabled:cursor-not-allowed text-left"
                >
                  <div className="w-10 h-10 shrink-0 bg-emerald-100 group-hover:bg-emerald-200 flex items-center justify-center transition-colors">
                    <FileCode size={20} className="text-emerald-700" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm font-serif font-bold text-iris-dark-brown group-hover:text-emerald-800 transition-colors">配方导出</span>
                    <span className="block text-[10px] text-stone-400 mt-0.5 leading-snug">导出 CSS / Tailwind / JSON 格式的色卡配方代码</span>
                  </div>
                  <div className="ml-auto shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <ArrowRight size={16} className="text-emerald-700" />
                  </div>
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="py-8 bg-iris-dark-brown/5 border-t border-iris-secondary/10 text-center text-[10px] tracking-widest text-[#7B6637]/60">
        <p>IRISLOOM DIGITAL RECONSTRUCTION SYSTEM · 数据库概论（实验）期末工程 · 荧光小鼠工作室</p>
      </footer>

      {/* Submission Modal */}
      <SubmissionModal
        isOpen={submissionOpen}
        onClose={() => setSubmissionOpen(false)}
        imageSrc={imageSrc}
        closeupSrc={closeupSrc}
        stripes={stripes.map(s => ({ r: parseInt(s.hex.substring(1, 3), 16) || 0, g: parseInt(s.hex.substring(3, 5), 16) || 0, b: parseInt(s.hex.substring(5, 7), 16) || 0, ratio: s.percent, name: s.name }))}
        paletteTitle={paletteTitle}
        cropX={cropX} cropY={cropY} cropW={cropW} cropH={cropH}
        volunteerImageId={mode === 'volunteer' ? volunteerImageId : null}
        onSuccess={() => {
          if (mode === 'volunteer') {
            triggerToast('色卡已保存至原图像！');
            setVolunteerImages(prev => prev.filter(img => img.image_id !== volunteerImageId));
            setVolunteerImageId(null); setImageSrc(null); setStripes([]); setCloseupSrc('');
          } else { triggerToast('提交成功！'); }
        }}
      />

      {/* Export Modal (CSS/TAILWIND/JSON tabs) */}
      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        initialTab={exportInitialTab}
        getExportCodeText={getExportCodeText}
        exportFormat={exportFormat}
        onFormatChange={setExportFormat}
      />

      {/* Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div initial={{ opacity: 0, y: 50, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, y: 20, x: '-50%' }}
            className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 bg-[#36271D] text-[#FFF] text-xs font-serif shadow-2xl tracking-wider straight-border border-iris-secondary/20 flex items-center gap-2">
            <Sparkles size={14} className="text-iris-secondary" />{toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
