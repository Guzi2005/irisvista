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
  Monitor,
} from 'lucide-react';
import { TRADITIONAL_COLORS } from './paletteTypes';
import { matchChineseColorName } from '@/src/utils/colorUtils';
import { SubmissionModal } from './SubmissionModal';
import { supabase, supabaseAdminPatch } from '@/src/lib/supabase';
import { useAuth } from '@/src/contexts/AuthContext';

// Color name matching via 901-entry Chinese color dictionary (Euclidean distance)
function getPreciseColorName(hex: string): string {
  const clean = hex.startsWith("#") ? hex : "#" + hex;
  const r = parseInt(clean.slice(1, 3), 16) || 0;
  const g = parseInt(clean.slice(3, 5), 16) || 0;
  const b = parseInt(clean.slice(5, 7), 16) || 0;
  return matchChineseColorName(r, g, b);
}

// Demo sample — practice only, cannot be uploaded
const DEMO_SAMPLE = { name: '人像风情原色', url: '/real_tibetan_portrait.jpg' };

export const PaletteMakerPage: React.FC = () => {
  // Navigation
  const navigate = useNavigate();
  const { user } = useAuth();
  const handleGoBack = () => {
    navigate('/', { state: { scrollTo: 'quick-entry' } });
  };

  // Mode: 'demo' = 练习样例, 'volunteer' = 志愿分析
  const [mode, setMode] = useState<'demo' | 'volunteer'>('demo');

  // Volunteer analysis data
  const [volunteerImages, setVolunteerImages] = useState<Array<{
    image_id: number;
    image_url: string;
    thumbnail_url: string | null;
    title: string | null;
    description: string | null;
  }>>([]);
  const [volunteerLoading, setVolunteerLoading] = useState(false);
  const [volunteerImageId, setVolunteerImageId] = useState<number | null>(null);

  // Submission modal
  const [submissionOpen, setSubmissionOpen] = useState(false);

  // State Management
  const [imageSrc, setImageSrc] = useState<string | null>(DEMO_SAMPLE.url);
  const [dragActive, setDragActive] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  
  // Crop Configuration (relative percentages 0-100)
  const [cropX, setCropX] = useState(20);
  const [cropY, setCropY] = useState(25);
  const [cropW, setCropW] = useState(60);
  const [cropH, setCropH] = useState(50);
  const [isDraggingCrop, setIsDraggingCrop] = useState<string | null>(null);
  
  // Track cursor reference points for drift-free dragging and resizing
  const dragStartPos = useRef({ 
    clientX: 0, 
    clientY: 0, 
    initialX: 0, 
    initialY: 0, 
    initialW: 0, 
    initialH: 0 
  });
  const workspaceRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Close-up image slice (as dataUrl)
  const [closeupSrc, setCloseupSrc] = useState<string>('');

  // Dual View Mode setup
  const [visualMode, setVisualMode] = useState<'composition' | 'digitized' | 'from_zero'>('digitized'); // composition = 构成色卡, digitized = 数字化色卡, from_zero = 从零自由合成
  
  // Digitized configuration variables representing woven design models
  const [wovenColumns, setWovenColumns] = useState<1 | 2 | 3>(3); // 1, 2, or 3 columns of woven fabrics
  const [stripeRepeats, setStripeRepeats] = useState<number>(1); // Repeat times of sequence pattern
  const [selectedStripeId, setSelectedStripeId] = useState<string | null>(null);
  const [brushSourceId, setBrushSourceId] = useState<string | null>(null);
  const [generalizeLevel, setGeneralizeLevel] = useState<number>(40); // 0 to 100, where 0 is highest fidelity, 100 is highest generalization
  const [rotationAngle, setRotationAngle] = useState<number>(0); // degrees, -45 to 45

  // Extracted proportional stripes
  const [paletteTitle, setPaletteTitle] = useState('「IRISLOOM」色彩复刻设计');
  const [stripes, setStripes] = useState<Array<{
    id: string;
    hex: string;
    name: string;
    percent: number; // proportional ratio shown visually
    basePercent: number; // original base percent
    coefficient: number; // multiplier, defaults to 1.0 (100%)
  }>>([]);

  const [columnsData, setColumnsData] = useState<Array<Array<{
    id: string;
    hex: string;
    name: string;
    percent: number;
    basePercent: number;
    coefficient: number;
  }>>>([]);

  // Magnifier state for color picking zoom lens
  const [magnifierPos, setMagnifierPos] = useState<{ x: number; y: number; pixelHex: string; show: boolean; refW?: number; refH?: number }>({ x: 0, y: 0, pixelHex: '#000000', show: false });
  const magnifierRef = useRef<HTMLDivElement>(null);
  const [activeColumnIdx, setActiveColumnIdx] = useState<number>(0);

  // Undo history: stores previous states for each column independently
  const [undoHistory, setUndoHistory] = useState<Array<Array<Array<{
    id: string;
    hex: string;
    name: string;
    percent: number;
    basePercent: number;
    coefficient: number;
  }>>>>([]);

  const updateStripesAndSync = (newStripesOrUpdater: typeof stripes | ((prev: typeof stripes) => typeof stripes)) => {
    if (typeof newStripesOrUpdater === 'function') {
      setStripes((prev) => {
        const next = newStripesOrUpdater(prev);
        setColumnsData(cols => {
          const updatedCols = [...cols];
          if (updatedCols[activeColumnIdx] !== undefined) {
            updatedCols[activeColumnIdx] = next;
          }
          return updatedCols;
        });
        return next;
      });
    } else {
      setStripes(newStripesOrUpdater);
      setColumnsData(cols => {
        const updatedCols = [...cols];
        if (updatedCols[activeColumnIdx] !== undefined) {
          updatedCols[activeColumnIdx] = newStripesOrUpdater;
        }
        return updatedCols;
      });
    }
  };

  // recalculatePercents: ALWAYS recompute from original basePercents,
  // ignoring any prior coefficient scaling. This prevents coefficient
  // drift where sliding accumulates on top of previous scaling.
  const recalculatePercents = (currentStripes: Array<{
    id: string;
    hex: string;
    name: string;
    percent: number;
    basePercent: number;
    coefficient: number;
  }>) => {
    // Step 1: compute scaled values from ORIGINAL basePercents
    const scaled = currentStripes.map(s =>
      (s.basePercent || s.percent || 10) * (s.coefficient !== undefined ? s.coefficient : 1.0)
    );
    const totalScaled = scaled.reduce((a, b) => a + b, 0) || 1;

    // Step 2: normalize to 100
    const withComputed = currentStripes.map((s, idx) => ({
      ...s,
      percent: Math.max(1, Math.round((scaled[idx] / totalScaled) * 100))
    }));

    // Step 3: align sum to exactly 100
    const total = withComputed.reduce((sum, s) => sum + s.percent, 0);
    if (total !== 100 && withComputed.length > 0) {
      withComputed[0].percent = Math.max(1, withComputed[0].percent + (100 - total));
    }
    return withComputed;
  };
  const [isExtracting, setIsExtracting] = useState(false);

  // Exporter Format Mode
  const [exportFormat, setExportFormat] = useState<'css' | 'tailwind' | 'json'>('css');
  const [copied, setCopied] = useState(false);

  // Trigger brief alert toasts
  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  // Calculate & render cut out Close-up picture using HTML Audio/Canvas
  const updateCloseupImage = (imgSrc: string) => {
    if (!imgSrc) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imgSrc;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sourceW = img.naturalWidth;
      const sourceH = img.naturalHeight;

      const sx = (cropX / 100) * sourceW;
      const sy = (cropY / 100) * sourceH;
      const sw = (cropW / 100) * sourceW;
      const sh = (cropH / 100) * sourceH;

      // Preserve original crop aspect ratio, max dimension = 400px
      const ar = sw / Math.max(sh, 1);
      const MAX_DIM = 400;
      let cW: number, cH: number;
      if (ar >= 1) {
        cW = MAX_DIM;
        cH = Math.round(MAX_DIM / ar);
      } else {
        cH = MAX_DIM;
        cW = Math.round(MAX_DIM * ar);
      }
      canvas.width = Math.max(1, cW);
      canvas.height = Math.max(1, cH);

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setCloseupSrc(dataUrl);
      
      // Auto trigger color analysis matching this detail
      extractColorsFromDetail(dataUrl);
    };
    img.onerror = () => {
      // Fallback
      setCloseupSrc(imgSrc);
    };
  };

  // Spectrum samplers for "IRISLOOM Precise High-Fidelity Color-key Generation"
  const extractColorsFromDetail = (detailBase64: string) => {
    setIsExtracting(true);
    const img = new Image();
    img.src = detailBase64;
    img.onload = () => {
      // --- Rotation pre-processing ---
      let sourceImg: HTMLImageElement | HTMLCanvasElement = img;
      if (rotationAngle !== 0) {
        const rotCanvas = document.createElement('canvas');
        const rotCtx = rotCanvas.getContext('2d');
        if (rotCtx) {
          const rad = (rotationAngle * Math.PI) / 180;
          const absRad = Math.abs(rad);
          const rotW = Math.ceil(img.naturalWidth * Math.cos(absRad) + img.naturalHeight * Math.sin(absRad));
          const rotH = Math.ceil(img.naturalWidth * Math.sin(absRad) + img.naturalHeight * Math.cos(absRad));
          rotCanvas.width = rotW;
          rotCanvas.height = rotH;
          rotCtx.translate(rotW / 2, rotH / 2);
          rotCtx.rotate(rad);
          rotCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
          sourceImg = rotCanvas;
        }
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      // Fine analysis grid, preserve aspect ratio, max dimension = 150px
      const imgAr = sourceImg.width / Math.max(sourceImg.height, 1);
      const MAX_ANALYSIS_DIM = 150;
      let width: number, height: number;
      if (imgAr >= 1) {
        width = MAX_ANALYSIS_DIM;
        height = Math.round(MAX_ANALYSIS_DIM / imgAr);
      } else {
        height = MAX_ANALYSIS_DIM;
        width = Math.round(MAX_ANALYSIS_DIM * imgAr);
      }
      width = Math.max(1, width);
      height = Math.max(1, height);
      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(sourceImg, 0, 0, width, height);
      
      const imgData = ctx.getImageData(0, 0, width, height).data;
      const allColsData: Array<Array<{
        id: string;
        hex: string;
        name: string;
        percent: number;
        basePercent: number;
        coefficient: number;
      }>> = [];

      for (let colIdx = 0; colIdx < wovenColumns; colIdx++) {
        // Find x boundaries for this column
        const colW = width / wovenColumns;
        const colStart = Math.floor(colIdx * colW);
        
        // Sampling corridor (25% to 75% region inside this column to avoid edge stitching lines)
        const corridorStart = colStart + Math.max(1, Math.floor(colW * 0.25));
        const corridorEnd = colStart + Math.max(2, Math.floor(colW * 0.75));

        const rowsRgb: { r: number; g: number; b: number }[] = [];
        for (let y = 0; y < height; y++) {
          let rSum = 0, gSum = 0, bSum = 0, count = 0;
          for (let x = corridorStart; x < corridorEnd; x++) {
            if (x < width && x >= 0) {
              const idx = (y * width + x) * 4;
              if (idx < imgData.length) {
                rSum += imgData[idx];
                gSum += imgData[idx + 1];
                bSum += imgData[idx + 2];
                count++;
              }
            }
          }
          rowsRgb.push({
            r: count > 0 ? Math.round(rSum / count) : 128,
            g: count > 0 ? Math.round(gSum / count) : 128,
            b: count > 0 ? Math.round(bSum / count) : 128
          });
        }

        // High-precision adaptive segmenter based on the selected mode:
        const isComp = (visualMode === 'composition');
        let generatedStripes;

        if (isComp) {
          // In composition mode, we generalize and merge color systems globally regardless of spatial position,
          // ensuring the color bands have a clear distinction from each other, while focusing on their relative proportions.
          
          // Maps generalizeLevel (0-100) to RGB Euclidean distance threshold (range: 0.5 to 600)
          const mergeDist = 0.5 + (generalizeLevel / 100) * 599.5;

          interface ColorCluster {
            r: number;
            g: number;
            b: number;
            count: number;
          }
          const clusters: ColorCluster[] = [];

          // Classify pixels in rowsRgb to clustered color basins
          rowsRgb.forEach((rowColor) => {
            let bestIdx = -1;
            let minDist = Infinity;

            for (let i = 0; i < clusters.length; i++) {
              const c = clusters[i];
              const dist = Math.sqrt(
                Math.pow(c.r - rowColor.r, 2) +
                Math.pow(c.g - rowColor.g, 2) +
                Math.pow(c.b - rowColor.b, 2)
              );
              if (dist < minDist) {
                minDist = dist;
                bestIdx = i;
              }
            }

            if (bestIdx !== -1 && minDist < mergeDist) {
              const c = clusters[bestIdx];
              // Weighted shift toward the newly classified row color
              c.r = (c.r * c.count + rowColor.r) / (c.count + 1);
              c.g = (c.g * c.count + rowColor.g) / (c.count + 1);
              c.b = (c.b * c.count + rowColor.b) / (c.count + 1);
              c.count++;
            } else {
              clusters.push({ r: rowColor.r, g: rowColor.g, b: rowColor.b, count: 1 });
            }
          });

          // Second pass: Ensure distinct color bands ("色带间颜色有一定区分")
          // By recursively finding too-close clusters (e.g. within mergeDist * 1.1) and merging them,
          // we guarantee a robust minimum perceptual separation between final palette segments.
          let finalClusters = [...clusters];
          let changed = true;
          while (changed) {
            changed = false;
            let minPairDist = Infinity;
            let pairA = -1;
            let pairB = -1;

            for (let i = 0; i < finalClusters.length; i++) {
              for (let j = i + 1; j < finalClusters.length; j++) {
                const c1 = finalClusters[i];
                const c2 = finalClusters[j];
                const dist = Math.sqrt(
                  Math.pow(c1.r - c2.r, 2) +
                  Math.pow(c1.g - c2.g, 2) +
                  Math.pow(c1.b - c2.b, 2)
                );
                if (dist < minPairDist) {
                  minPairDist = dist;
                  pairA = i;
                  pairB = j;
                }
              }
            }

            if (pairA !== -1 && minPairDist < mergeDist * 1.1) {
              const c1 = finalClusters[pairA];
              const c2 = finalClusters[pairB];
              
              const isFirstLarger = c1.count >= c2.count;
              const target = isFirstLarger ? c1 : c2;
              const source = isFirstLarger ? c2 : c1;

              target.r = (target.r * target.count + source.r * source.count) / (target.count + source.count);
              target.g = (target.g * target.count + source.g * source.count) / (target.count + source.count);
              target.b = (target.b * target.count + source.b * source.count) / (target.count + source.count);
              target.count += source.count;

              const rejectIdx = isFirstLarger ? pairB : pairA;
              finalClusters.splice(rejectIdx, 1);
              changed = true;
            }
          }

          // Sort final clusters by pixel density (proportion) in descending order to represent the composition beautifully
          finalClusters.sort((a, b) => b.count - a.count);

          const totalClusterRows = finalClusters.reduce((sum, c) => sum + c.count, 0) || 1;
          generatedStripes = finalClusters.map((cluster, index) => {
            const ratio = Math.max(2, Math.round((cluster.count / totalClusterRows) * 100));
            const hex = '#' + [cluster.r, cluster.g, cluster.b].map(x => {
              const h = Math.max(0, Math.min(255, Math.round(x))).toString(16);
              return h.length === 1 ? '0' + h : h;
            }).join('').toUpperCase();

            return {
              id: `stripe-${colIdx}-${index}-${Date.now()}`,
              hex,
              name: getPreciseColorName(hex),
              percent: ratio,
              basePercent: ratio,
              coefficient: 1.0
            };
          });

        } else {
          // Digitized mode: keep spatial continuous row segmentation to represent actual physical weave design
          const shiftThreshold = 0.2 + (generalizeLevel / 100) * 199.8; // range: 0.2 to 200

          const computeSegments = (threshold: number) => {
            const segs: { r: number; g: number; b: number; rowCount: number }[] = [];
            if (rowsRgb.length === 0) return segs;
            
            let currentSeg = { r: rowsRgb[0].r, g: rowsRgb[0].g, b: rowsRgb[0].b, rowCount: 1 };
            
            for (let y = 1; y < height; y++) {
              const rowColor = rowsRgb[y];
              const diff = Math.sqrt(
                Math.pow(currentSeg.r - rowColor.r, 2) +
                Math.pow(currentSeg.g - rowColor.g, 2) +
                Math.pow(currentSeg.b - rowColor.b, 2)
              );
              
              if (diff < threshold) {
                const w = currentSeg.rowCount;
                currentSeg.r = Math.round((currentSeg.r * w + rowColor.r) / (w + 1));
                currentSeg.g = Math.round((currentSeg.g * w + rowColor.g) / (w + 1));
                currentSeg.b = Math.round((currentSeg.b * w + rowColor.b) / (w + 1));
                currentSeg.rowCount++;
              } else {
                segs.push({ ...currentSeg });
                currentSeg = { r: rowColor.r, g: rowColor.g, b: rowColor.b, rowCount: 1 };
              }
            }
            segs.push({ ...currentSeg });
            return segs;
          };

          const finalSegments = computeSegments(shiftThreshold);

          // Smooth out pixel scale noise transitions while retaining micro-stripes of 1 pixel height (提高精度)
          const cleanedSegments: typeof finalSegments = [];
          for (const seg of finalSegments) {
            if (seg.rowCount >= 1 || cleanedSegments.length === 0) {
              cleanedSegments.push(seg);
            } else if (cleanedSegments.length > 0) {
              const prev = cleanedSegments[cleanedSegments.length - 1];
              const newWeight = prev.rowCount + seg.rowCount;
              prev.r = Math.round((prev.r * prev.rowCount + seg.r * seg.rowCount) / newWeight);
              prev.g = Math.round((prev.g * prev.rowCount + seg.g * seg.rowCount) / newWeight);
              prev.b = Math.round((prev.b * prev.rowCount + seg.b * seg.rowCount) / newWeight);
              prev.rowCount = newWeight;
            }
          }

          const totalRows = cleanedSegments.reduce((sum, s) => sum + s.rowCount, 0) || 1;
          generatedStripes = cleanedSegments.map((seg, index) => {
            const ratio = Math.max(2, Math.round((seg.rowCount / totalRows) * 100));
            const hex = '#' + [seg.r, seg.g, seg.b].map(x => {
              const h = Math.max(0, Math.min(255, x)).toString(16);
              return h.length === 1 ? '0' + h : h;
            }).join('').toUpperCase();

            return {
              id: `stripe-${colIdx}-${index}-${Date.now()}`,
              hex,
              name: getPreciseColorName(hex),
              percent: ratio,
              basePercent: ratio,
              coefficient: 1.0
            };
          });
        }

        // Scale up or align total ratio precisely to 100%
        const totalRatio = generatedStripes.reduce((s, st) => s + st.percent, 0);
        if (generatedStripes.length > 0 && totalRatio !== 100) {
          generatedStripes[0].percent += (100 - totalRatio);
          generatedStripes[0].basePercent += (100 - totalRatio);
        }

        allColsData.push(generatedStripes);
      }

      setColumnsData(allColsData);
      const targetColIdx = Math.min(activeColumnIdx, allColsData.length - 1);
      setActiveColumnIdx(targetColIdx >= 0 ? targetColIdx : 0);
      setStripes(allColsData[targetColIdx >= 0 ? targetColIdx : 0] || []);
      setIsExtracting(false);
    };
    img.onerror = () => {
      setIsExtracting(false);
    };
  };

  // Re-run crop and colors when slice inputs adjust
  useEffect(() => {
    if (imageSrc) {
      updateCloseupImage(imageSrc);
    }
  }, [cropX, cropY, cropW, cropH, imageSrc]);

  // Re-run color analysis when columns count, mode, generalization level, or rotation changes
  useEffect(() => {
    if (closeupSrc && (visualMode === 'composition' || visualMode === 'digitized')) {
      extractColorsFromDetail(closeupSrc);
    }
  }, [wovenColumns, visualMode, generalizeLevel, rotationAngle]);

  // Fetch volunteer images: parent_id IS NULL AND stripes_data IS NULL
  useEffect(() => {
    if (mode !== 'volunteer') return;
    setVolunteerLoading(true);
    supabase
      .from('images')
      .select('image_id, image_url, thumbnail_url, title, description')
      .is('parent_id', null)
      .is('stripes_data', null)
      .order('uploaded_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (error) {
          console.error('Fetch volunteer images failed:', error);
          triggerToast('加载志愿分析图像失败');
        } else {
          setVolunteerImages(data || []);
        }
        setVolunteerLoading(false);
      });
  }, [mode]);

  const handleSelectVolunteerImage = (img: typeof volunteerImages[0]) => {
    setVolunteerImageId(img.image_id);
    setImageSrc(img.image_url);
    setPaletteTitle(img.title || '志愿分析色卡');
    setStripes([]);
    setColumnsData([]);
    setCloseupSrc('');
  };

  const handleModeSwitch = (newMode: 'demo' | 'volunteer') => {
    setMode(newMode);
    setVolunteerImageId(null);
    setStripes([]);
    setColumnsData([]);
    setCloseupSrc('');
    if (newMode === 'demo') {
      setImageSrc(DEMO_SAMPLE.url);
      setPaletteTitle(DEMO_SAMPLE.name + '提取色卡');
    } else {
      setImageSrc(null);
      setPaletteTitle('志愿分析色卡');
    }
  };

  // Drop-n-upload controls
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.type.startsWith('image/')) {
        triggerToast('请确保上传的是PNG或JPEG图片格式');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        setImageSrc(ev.target?.result as string);
        setPaletteTitle((file.name.split('.')[0] || '自传服饰细节') + '色卡提取');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(true);
  };

  const handleDragLeave = () => {
    setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (!file.type.startsWith('image/')) {
        triggerToast('请上传图片文件');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        setImageSrc(ev.target?.result as string);
        setPaletteTitle((file.name.split('.')[0] || '自备服饰细节') + '色卡提取');
      };
      reader.readAsDataURL(file);
    }
  };

  // Adjust/Edit discrete stripes proportions manually by scaling the stripe's multiplier coefficient (pulling it from 0% to 200%, with center=100%)
  const handleStripeCoefficientChange = (idx: number, newValPercent: number) => {
    const updated = [...stripes];
    updated[idx].coefficient = newValPercent / 100;
    
    // Recalculate percent based on bases and coefficients
    const normalized = recalculatePercents(updated);
    updateStripesAndSync(normalized);
  };

  // Delete stripe node — even redistribution after removal
  const handleDeleteStripe = (id: string) => {
    if (stripes.length <= 1) {
      triggerToast('色卡至少需要包含 1 种核心纯度色值');
      return;
    }
    const filtered = stripes.filter(s => s.id !== id);

    // Even redistribution — all remaining stripes get proportional heights
    // NOTE: we do NOT touch basePercent here; it stays as originally extracted.
    // Only percent and coefficient are reset.
    const totalRemaining = filtered.reduce((sum, s) => sum + s.basePercent, 0) || 100;
    filtered.forEach((s, i) => {
      s.percent = Math.max(1, Math.round((s.basePercent / totalRemaining) * 100));
      s.coefficient = 1.0;
    });
    // Align to 100
    const total = filtered.reduce((sum, s) => sum + s.percent, 0);
    if (filtered.length > 0 && total !== 100) {
      filtered[0].percent = Math.max(1, filtered[0].percent + (100 - total));
    }

    updateStripesAndSync(filtered);
  };

  // Add stripe node (supports up to 24 slots now for rich multi-color woven representation)
  const handleAddStripe = () => {
    if (stripes.length >= 24) {
      triggerToast('精密色度库最多支持 24 种色标排布，过密会导致物理展示不易分辨');
      return;
    }
    const randomHex = TRADITIONAL_COLORS[Math.floor(Math.random() * TRADITIONAL_COLORS.length)].hex;
    const newStripe = {
      id: `stripe-add-${Date.now()}`,
      hex: randomHex,
      name: getPreciseColorName(randomHex),
      percent: 10,
      basePercent: 10,   // original ratio for coefficient calc
      coefficient: 1.0
    };

    if (visualMode === 'from_zero') {
      const combined = [...stripes, newStripe];
      // Normalize so total basePercents sum to 100
      const totalBase = combined.reduce((acc, s) => acc + s.basePercent, 0) || 1;
      combined.forEach(s => {
        s.percent = Math.max(2, Math.round((s.basePercent / totalBase) * 100));
        s.coefficient = 1.0;
      });
      const finalSum = combined.reduce((acc, s) => acc + s.percent, 0);
      if (finalSum !== 100 && combined.length > 0) {
        combined[0].percent += (100 - finalSum);
      }
      updateStripesAndSync(combined);
    } else {
      const combined = [...stripes, newStripe];
      const totalBase = combined.reduce((acc, s) => acc + s.basePercent, 0) || 1;
      combined.forEach(s => {
        s.percent = Math.max(2, Math.round((s.basePercent / totalBase) * 100));
        s.coefficient = 1.0;
      });
      const finalSum = combined.reduce((acc, s) => acc + s.percent, 0);
      if (finalSum !== 100 && combined.length > 0) {
        combined[0].percent += (100 - finalSum);
      }
      updateStripesAndSync(combined);
    }
  };

  // Color selection handle for picking from preview or text inputs directly
  const handleStripeColorChange = (idx: number, hex: string) => {
    const updated = [...stripes];
    updated[idx].hex = hex;
    updated[idx].name = getPreciseColorName(hex);
    updateStripesAndSync(updated);
  };

  // Color picker event manual update
  const handleStripeNameChange = (idx: number, name: string) => {
    const updated = [...stripes];
    updated[idx].name = name;
    updateStripesAndSync(updated);
  };

  // Magnifier: show zoom lens on hover over closeup image for precise color picking
  const handleMagnifierMove = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!closeupSrc) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const pxX = Math.floor((x / rect.width) * 400);
    const pxY = Math.floor((y / rect.height) * 400);

    // Sample pixel color at cursor position
    const imgObj = new Image();
    imgObj.src = closeupSrc;
    imgObj.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 400;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(imgObj, 0, 0, 400, 400);
        const sx = Math.max(0, Math.min(399, pxX));
        const sy = Math.max(0, Math.min(399, pxY));
        const pixelData = ctx.getImageData(sx, sy, 1, 1).data;
        const [rVal, gVal, bVal] = [pixelData[0], pixelData[1], pixelData[2]];
        const hex = '#' + [rVal, gVal, bVal].map(val => {
          const h = val.toString(16);
          return h.length === 1 ? '0' + h : h;
        }).join('').toUpperCase();

        setMagnifierPos({ x, y, pixelHex: hex, show: true, refW: rect.width, refH: rect.height });
      } catch { /* ignore cross-origin errors */ }
    };
  };

  const handleMagnifierLeave = () => {
    setMagnifierPos(prev => ({ ...prev, show: false }));
  };

  // Extract color at coordinate from Closeup pixel click
  const handleCloseupClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!closeupSrc) return;
    const imgElement = e.currentTarget;
    const rect = imgElement.getBoundingClientRect();
    
    // Pixel coordinate location relative to rendered boundary
    const clickXRelative = e.clientX - rect.left;
    const clickYRelative = e.clientY - rect.top;
    
    const pxX = Math.floor((clickXRelative / rect.width) * 400);
    const pxY = Math.floor((clickYRelative / rect.height) * 400);
    
    const imgObj = new Image();
    imgObj.src = closeupSrc;
    imgObj.onload = () => {
      const offscreenCanvas = document.createElement('canvas');
      offscreenCanvas.width = 400;
      offscreenCanvas.height = 400;
      const oCtx = offscreenCanvas.getContext('2d');
      if (!oCtx) return;
      
      oCtx.drawImage(imgObj, 0, 0, 400, 400);
      try {
        const pixelData = oCtx.getImageData(Math.max(0, Math.min(399, pxX)), Math.max(0, Math.min(399, pxY)), 1, 1).data;
        const [rVal, gVal, bVal] = [pixelData[0], pixelData[1], pixelData[2]];
        const hex = '#' + [rVal, gVal, bVal].map(val => {
          const h = val.toString(16);
          return h.length === 1 ? '0' + h : h;
        }).join('').toUpperCase();
        
        const colorName = getPreciseColorName(hex);
        
        const newStripe = {
          id: 'stripe-zero-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
          hex: hex,
          name: colorName,
          percent: 10,
        };
        
        if (visualMode === 'from_zero') {
          // Add and evenly redistribute — every stripe gets equal height
          updateStripesAndSync(prev => {
            const next = [...prev, newStripe];
            const evenPercent = Math.floor(100 / next.length);
            const remainder = 100 - (evenPercent * next.length);
            next.forEach((s, i) => {
              s.percent = evenPercent + (i < remainder ? 1 : 0);
            });
            return next;
          });
          triggerToast(`已汲取颜色并加入序列: ${colorName} (${hex})`);
        } else {
          // In digitized/composition mode, we add the stripe and automatically distribute proportion
          updateStripesAndSync(prev => {
            const next = [...prev, newStripe];
            const sum = next.reduce((acc, s) => acc + s.percent, 0);
            const ratio = 100 / sum;
            next.forEach(s => { s.percent = Math.max(2, Math.round(s.percent * ratio)); });
            const finalSum = next.reduce((acc, s) => acc + s.percent, 0);
            if (finalSum !== 100 && next.length > 0) {
              next[0].percent += (100 - finalSum);
            }
            return next;
          });
          triggerToast(`已汲取色彩加入色卡: ${colorName} (${hex})`);
        }
      } catch (error) {
        console.error('Error picking color:', error);
      }
    };
  };

  const handleClearStripes = () => {
    // Snapshot before clearing (for undo)
    if (stripes.length > 0) {
      setUndoHistory(prev => [...prev.slice(-19), columnsData.map(col => [...col])]);
    }
    updateStripesAndSync([]);
    triggerToast(`已清空第 ${activeColumnIdx + 1} 列色卡`);
  };

  const handleUndo = () => {
    setUndoHistory(prev => {
      if (prev.length === 0) {
        triggerToast('没有可撤回的操作');
        return prev;
      }
      const last = prev[prev.length - 1];
      setColumnsData(last);
      setStripes(last[activeColumnIdx] || []);
      triggerToast('已撤回上一步操作');
      return prev.slice(0, -1);
    });
  };

  // Crop Drag Event Handlers (Clipper Interactive Overlay Widget - DRIFT-FREE)
  // Aspect ratio is LOCKED: height fills the container, width follows ratio.
  const handleCropMouseDown = (e: React.MouseEvent, type: string) => {
    e.preventDefault();
    if (!workspaceRef.current) return;
    setIsDraggingCrop(type);
    
    dragStartPos.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      initialX: cropX,
      initialY: cropY,
      initialW: cropW,
      initialH: cropH,
    };
  };

  // Clamp aspect ratio to [1/4, 4] — purely defensive, not driven
  const clampAspect = (w: number, h: number): [number, number] => {
    const MIN_AR = 0.25;
    const MAX_AR = 4.0;
    const ar = w / Math.max(h, 1);
    if (ar > MAX_AR) return [Math.round(h * MAX_AR), h];
    if (ar < MIN_AR) return [w, Math.round(w / MIN_AR)];
    return [w, h];
  };

  const handleCropMouseMove = (e: MouseEvent) => {
    if (!isDraggingCrop || !workspaceRef.current) return;
    const rect = workspaceRef.current.getBoundingClientRect();
    const deltaXPct = ((e.clientX - dragStartPos.current.clientX) / rect.width) * 100;
    const deltaYPct = ((e.clientY - dragStartPos.current.clientY) / rect.height) * 100;

    if (isDraggingCrop === 'box') {
      // Free move — no aspect constraint
      let nextX = dragStartPos.current.initialX + deltaXPct;
      let nextY = dragStartPos.current.initialY + deltaYPct;
      if (nextX < 0) nextX = 0;
      if (nextX + cropW > 100) nextX = 100 - cropW;
      if (nextY < 0) nextY = 0;
      if (nextY + cropH > 100) nextY = 100 - cropH;
      setCropX(Math.round(nextX));
      setCropY(Math.round(nextY));
    } else {
      // Free resize — W and H independent, only clamp [1/4, 4] at the end
      if (isDraggingCrop === 'se') {
        let nW = dragStartPos.current.initialW + deltaXPct;
        let nH = dragStartPos.current.initialH + deltaYPct;
        if (cropX + nW > 100) nW = 100 - cropX;
        if (cropY + nH > 100) nH = 100 - cropY;
        nW = Math.max(8, Math.round(nW));
        nH = Math.max(8, Math.round(nH));
        const [cW, cH] = clampAspect(nW, nH);
        setCropW(cW); setCropH(cH);

      } else if (isDraggingCrop === 'sw') {
        let nW = dragStartPos.current.initialW - deltaXPct;
        let nH = dragStartPos.current.initialH + deltaYPct;
        let nX = dragStartPos.current.initialX + deltaXPct;
        if (nX < 0) { nW = dragStartPos.current.initialW + dragStartPos.current.initialX; nX = 0; }
        if (cropY + nH > 100) nH = 100 - cropY;
        nW = Math.max(8, Math.round(nW));
        nH = Math.max(8, Math.round(nH));
        const [cW, cH] = clampAspect(nW, nH);
        setCropX(Math.max(0, Math.round(nX)));
        setCropW(cW); setCropH(cH);

      } else if (isDraggingCrop === 'ne') {
        let nW = dragStartPos.current.initialW + deltaXPct;
        let nH = dragStartPos.current.initialH - deltaYPct;
        let nY = dragStartPos.current.initialY + deltaYPct;
        if (nY < 0) { nH = dragStartPos.current.initialH + dragStartPos.current.initialY; nY = 0; }
        if (cropX + nW > 100) nW = 100 - cropX;
        nW = Math.max(8, Math.round(nW));
        nH = Math.max(8, Math.round(nH));
        const [cW, cH] = clampAspect(nW, nH);
        setCropY(Math.max(0, Math.round(nY)));
        setCropW(cW); setCropH(cH);

      } else if (isDraggingCrop === 'nw') {
        let nW = dragStartPos.current.initialW - deltaXPct;
        let nH = dragStartPos.current.initialH - deltaYPct;
        let nX = dragStartPos.current.initialX + deltaXPct;
        let nY = dragStartPos.current.initialY + deltaYPct;
        if (nX < 0) { nW = dragStartPos.current.initialW + dragStartPos.current.initialX; nX = 0; }
        if (nY < 0) { nH = dragStartPos.current.initialH + dragStartPos.current.initialY; nY = 0; }
        nW = Math.max(8, Math.round(nW));
        nH = Math.max(8, Math.round(nH));
        const [cW, cH] = clampAspect(nW, nH);
        setCropX(Math.max(0, Math.round(nX)));
        setCropY(Math.max(0, Math.round(nY)));
        setCropW(cW); setCropH(cH);
      }
    }
  };

  const handleCropMouseUp = () => {
    setIsDraggingCrop(null);
  };

  useEffect(() => {
    if (isDraggingCrop) {
      window.addEventListener('mousemove', handleCropMouseMove);
      window.addEventListener('mouseup', handleCropMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleCropMouseMove);
      window.removeEventListener('mouseup', handleCropMouseUp);
    };
  }, [isDraggingCrop, cropX, cropY, cropW, cropH]);

  // Code formats text generation
  const getExportCodeText = () => {
    if (exportFormat === 'css') {
      return `:root {
  /* ${paletteTitle} - CSS variables */
${stripes.map((s, idx) => `  --color-loom-${idx}: ${s.hex}; /* ${s.name} - Proportion Ratio: ${s.percent}% */`).join('\n')}
}`;
    } else if (exportFormat === 'tailwind') {
      return `// Tailwind config palette
module.exports = {
  theme: {
    extend: {
      colors: {
        loom: {
${stripes.map((s, idx) => `          '${idx}': '${s.hex}', // ${s.name} (${s.percent}%)`).join('\n')}
        }
      }
    }
  }
}`;
    } else {
      return JSON.stringify({
        palette_meta: {
          title: paletteTitle,
          timestamp: new Date().toISOString(),
          app: "IrisLoom Heritage Digital Loom"
        },
        stripes: stripes.map(s => ({
          color_name: s.name,
          hex_code: s.hex,
          weight_percent: s.percent
        }))
      }, null, 2);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(getExportCodeText());
    setCopied(true);
    triggerToast('代码已复制至剪贴板!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPngCard = () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      triggerToast('渲染画布出错');
      return;
    }

    // Modern styled high definition poster size: 800 x 1200
    canvas.width = 800;
    canvas.height = 1200;

    // Load closeup detail image
    const detailImg = new Image();
    const detailUrl = closeupSrc;

    if (detailUrl && !detailUrl.startsWith('data:')) {
      detailImg.crossOrigin = 'anonymous';
    }

    let detailLoaded = false;

    const tryDrawPoster = (withImages = true) => {
      if (!detailLoaded) return;

      // Background filling (warm heritage cream)
      ctx.fillStyle = '#FAF7F2';
      ctx.fillRect(0, 0, 800, 1200);

      // Decorative margins / grid lines
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(123, 102, 55, 0.2)';
      ctx.strokeRect(30, 30, 740, 1140);
      ctx.strokeRect(34, 34, 732, 1132);

      // DRAW THE HAND-TUNED RAINBOW BAR AT THE VERY TOP OF THE POSTER!
      // Rainbow colors sequence: #5B4A9C, #4A90D9, #408C91, #8A987F, #A9803D, #AD4C4E, #C5B789 (7 colors)
      const rainbowColors = ['#5B4A9C', '#4A90D9', '#408C91', '#8A987F', '#A9803D', '#AD4C4E', '#C5B789'];
      const barWidth = 732 / rainbowColors.length;
      rainbowColors.forEach((color, idx) => {
        ctx.fillStyle = color;
        ctx.fillRect(34 + idx * barWidth, 34, barWidth, 8); // nice distinct thin bar
      });

      // Color-sculpted typography header copying the premium palette theme
      const letters = ['I', 'R', 'I', 'S', 'L', 'O', 'O', 'M'];
      const letterColors = ['#AD4C4E', '#A9803D', '#8A987F', '#408C91', '#4A90D9', '#5B4A9C', '#C5B789', '#AD4C4E'];
      ctx.font = '900 68px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      
      const letterSpacing = 4; 
      const letterWidths = letters.map(l => ctx.measureText(l).width);
      const totalStringWidth = letterWidths.reduce((sum, w) => sum + w, 0) + (letters.length - 1) * letterSpacing;

      let currentX = 400 - totalStringWidth / 2;
      letters.forEach((char, charIdx) => {
        ctx.fillStyle = letterColors[charIdx];
        ctx.fillText(char, currentX, 105);
        currentX += letterWidths[charIdx] + letterSpacing;
      });
      ctx.textBaseline = 'alphabetic'; // Restore standard baseline

      ctx.textAlign = 'center';
      ctx.font = 'bold 9px Helvetica, sans-serif';
      ctx.fillStyle = '#A9803D';
      ctx.fillText('DIGITAL ETHNIC WEAVE COLOR LOOM · IRISVISTA HERITAGE LABS', 400, 160);

      // Draw the cropped detail image and color stripes side by side (左右并排展示 - 修复至最完美的经典1:1版本，无需背景摄影图)
      ctx.fillStyle = '#FFF';
      ctx.fillRect(55, 175, 340, 340);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(123, 102, 55, 0.2)';
      ctx.strokeRect(55, 175, 340, 340);
      
      if (withImages && detailImg.complete && detailImg.width > 0) {
        ctx.drawImage(detailImg, 60, 180, 330, 330);
      } else {
        // Draw standard elegant placeholder
        ctx.save();
        ctx.strokeStyle = 'rgba(123, 102, 55, 0.15)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(60, 180);
        ctx.lineTo(390, 510);
        ctx.moveTo(390, 180);
        ctx.lineTo(60, 510);
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(123, 102, 55, 0.45)';
        ctx.font = 'italic 10px serif';
        ctx.textAlign = 'center';
        ctx.fillText('IRISLOOM HERITAGE ANALYZER', 225, 345);
        ctx.restore();
      }

      ctx.fillStyle = '#FFF';
      ctx.fillRect(405, 175, 340, 340);
      ctx.strokeRect(405, 175, 340, 340);

      const drawX = 410;
      const drawY = 180;
      const drawWidth = 330;
      const drawHeight = 330;

      const totalStripePercent = stripes.reduce((sum, s) => sum + s.percent, 0) || 100;

      if (visualMode === 'composition') {
        let accumulatedY = 0;
        stripes.forEach((stripe) => {
          const h = (stripe.percent / totalStripePercent) * drawHeight;
          ctx.fillStyle = stripe.hex;
          ctx.fillRect(drawX, drawY + accumulatedY, drawWidth, h);

          const r = parseInt(stripe.hex.substring(1, 3), 16) || 0;
          const g = parseInt(stripe.hex.substring(3, 5), 16) || 0;
          const b = parseInt(stripe.hex.substring(5, 7), 16) || 0;
          const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;

          if (h >= 14) {
            ctx.fillStyle = luminance > 150 ? '#222' : '#FFF';
            ctx.font = 'bold 9px font-sans';
            ctx.fillText(`✦ ${stripe.name} [${Math.round((stripe.percent / totalStripePercent) * 100)}%]`, drawX + 10, drawY + accumulatedY + (h / 2) + 3);
            ctx.fillText(stripe.hex, drawX + drawWidth - 65, drawY + accumulatedY + (h / 2) + 3);
          }

          accumulatedY += h;
        });
      } else {
        const colW = drawWidth / wovenColumns;
        const totalHeight = drawHeight;
        
        for (let col = 0; col < wovenColumns; col++) {
          const colX = drawX + col * colW;
          let drawingY = 0;
          const repeatH = totalHeight / stripeRepeats;
          const colStripes = columnsData[col] || stripes;
          const colTotalStripePercent = colStripes.reduce((sum, s) => sum + s.percent, 0) || 100;

          for (let rep = -1; rep <= stripeRepeats + 1; rep++) {
            const repStartY = drawY + rep * repeatH;

            colStripes.forEach((stripe) => {
              const stripeH = (stripe.percent / colTotalStripePercent) * repeatH;
              const actualY = Math.max(drawY, Math.min(drawY + totalHeight, repStartY + drawingY));
              const actualH = Math.min(drawY + totalHeight, repStartY + drawingY + stripeH) - actualY;

              if (actualH > 0) {
                ctx.fillStyle = stripe.hex;
                ctx.fillRect(colX, actualY, colW, actualH);
              }
              drawingY += stripeH;
            });
            drawingY = 0;
          }

          if (col > 0) {
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(255,255,255,0.25)';
            ctx.setLineDash([3, 5]);
            ctx.beginPath();
            ctx.moveTo(colX, drawY);
            ctx.lineTo(colX, drawY + totalHeight);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }

      // Center layout Metadata text (Title & Date)
      ctx.textAlign = 'center';
      ctx.fillStyle = '#36271D';
      ctx.font = 'bold 22px "Noto Serif SC", serif';
      ctx.fillText(paletteTitle, 400, 555);

      ctx.fillStyle = '#7B6637';
      ctx.font = 'normal 10px font-sans';
      ctx.fillText(`IRISLOOM DIGITAL SPECTRUM ANALYSIS · ${new Date().toLocaleDateString()} UTC`, 400, 578);

      // Render pristine bottom Color Palette Catalog Grid with automatic layout adjustment based on number of colors
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px "Space Grotesk", Arial, Helvetica, sans-serif';
      ctx.fillStyle = '#36271D';
      ctx.fillText('IRISLOOM SPECTRUM REPLICAS · 色彩检测及复刻图谱', 400, 622);

      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(54, 39, 29, 0.08)';
      ctx.beginPath();
      ctx.moveTo(100, 636);
      ctx.lineTo(700, 636);
      ctx.stroke();

      const numColors = stripes.length;
      let cols = 4;
      let colWidth = 170;
      let swatchW = 14;
      let swatchH = 12;
      let fontSizeHex = 9;
      let fontSizeName = 8.5;

      if (numColors <= 4) {
        cols = 1;
        colWidth = 600;
        swatchW = 40;
        swatchH = 30;
        fontSizeHex = 14;
        fontSizeName = 12;
      } else if (numColors <= 10) {
        cols = 2;
        colWidth = 300;
        swatchW = 32;
        swatchH = 24;
        fontSizeHex = 12;
        fontSizeName = 11;
      } else if (numColors <= 20) {
        cols = 3;
        colWidth = 200;
        swatchW = 26;
        swatchH = 20;
        fontSizeHex = 11;
        fontSizeName = 10;
      } else if (numColors <= 40) {
        cols = 4;
        colWidth = 150;
        swatchW = 22;
        swatchH = 16;
        fontSizeHex = 10;
        fontSizeName = 9;
      } else if (numColors <= 70) {
        cols = 5;
        colWidth = 120;
        swatchW = 18;
        swatchH = 14;
        fontSizeHex = 9;
        fontSizeName = 8.5;
      } else if (numColors <= 100) {
        cols = 6;
        colWidth = 100;
        swatchW = 16;
        swatchH = 12;
        fontSizeHex = 8.5;
        fontSizeName = 8;
      } else {
        cols = 7;
        colWidth = 86;
        swatchW = 14;
        swatchH = 11;
        fontSizeHex = 8;
        fontSizeName = 7.5;
      }

      const numRows = Math.ceil(numColors / cols);
      const availableHeight = 430; // Vertical bounding space Y: 660 to 1090

      // Dynamic row gap: fill the available space evenly
      let rowGap = Math.max(20, Math.floor(availableHeight / Math.max(1, numRows)));

      // Adjust metrics down if rows count is extremely high
      if (numRows > 14) {
        fontSizeHex = 7.5;
        fontSizeName = 7;
        swatchH = Math.min(swatchH, 10);
        swatchW = Math.min(swatchW, 10);
        rowGap = Math.max(16, rowGap);
      } else if (numRows > 10) {
        fontSizeHex = Math.min(fontSizeHex, 8.5);
        fontSizeName = Math.min(fontSizeName, 8);
        swatchH = Math.min(swatchH, 12);
        swatchW = Math.min(swatchW, 12);
        rowGap = Math.max(18, rowGap);
      }

      // Start from top of available area, let content flow down and fill space
      const swatchY = 660;

      const startX = 400 - ((cols * colWidth) / 2) + 5;

      ctx.textAlign = 'left';
      stripes.forEach((stripe, sIdx) => {
        const colIdx = sIdx % cols;
        const rowIdx = Math.floor(sIdx / cols);

        const chipX = startX + colIdx * colWidth;
        const chipY = swatchY + rowIdx * rowGap;

        if (chipY > 1095) return; // Cutoff safety

        // Color Block chip
        ctx.fillStyle = stripe.hex;
        ctx.fillRect(chipX, chipY, swatchW, swatchH);

        // Frame border around chip
        ctx.lineWidth = 0.5;
        ctx.strokeStyle = '#36271D';
        ctx.strokeRect(chipX, chipY, swatchW, swatchH);

        // Color hex value
        ctx.fillStyle = '#1C1510';
        ctx.font = `bold ${fontSizeHex}px "JetBrains Mono", Courier, monospace`;
        ctx.fillText(stripe.hex, chipX + swatchW + 8, chipY + swatchH / 2 + 2);

        // Color name text (shortened beautifully based on dynamic column width and metadata sizing)
        ctx.fillStyle = '#6E5D53';
        ctx.font = `${fontSizeName}px "Noto Serif SC", serif`;

        const hexWidthEstimate = Math.ceil(7 * 0.65 * fontSizeHex);
        const nameX = chipX + swatchW + 8 + hexWidthEstimate + 10; // 10px protective padding

        let displayName = stripe.name;
        const remainingWidth = colWidth - (swatchW + 8 + hexWidthEstimate + 16);
        const charWidthEstimate = fontSizeName * 0.85;
        const maxCharLen = Math.floor(remainingWidth / charWidthEstimate);
        const minCharLen = 4; // Keep at least 4 chars
        if (displayName.length > maxCharLen && maxCharLen >= minCharLen) {
          displayName = displayName.substring(0, Math.max(minCharLen - 1, maxCharLen - 1)) + '..';
        }
        ctx.fillText(displayName, nameX, chipY + swatchH / 2 + 2);
      });
      ctx.textBaseline = 'alphabetic'; // Reset

      // Beautiful footnote labels
      ctx.fillStyle = 'rgba(54, 39, 29, 0.45)';
      ctx.textAlign = 'center';
      ctx.font = '9px font-mono';
      ctx.fillText('© 2026 IRISVISTA LABS. CO-CREATED WITH EXPERT COLOR CLASSIFICATION LOOM.', 400, 1120);
      ctx.fillText('数据库概论（实验）期末工程 · 荧光小鼠工作室', 400, 1140);

      // Trigger file download
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `${paletteTitle || '色卡导出'}.png`;
        link.href = dataUrl;
        link.click();
        triggerToast('IRISLOOM 彩虹色卡海报已生成并成功保存!');
      } catch (err) {
        console.warn('Canvas serialization with images failed due to taint restriction, generating pristine vector poster:', err);
        ctx.clearRect(0, 0, 800, 1200);
        tryDrawPoster(false);
      }
    };

    // Parallel loading control
    detailImg.onload = () => {
      detailLoaded = true;
      tryDrawPoster();
    };
    detailImg.onerror = () => {
      detailLoaded = true;
      tryDrawPoster();
    };
    if (closeupSrc) {
      detailImg.src = closeupSrc;
    } else {
      detailLoaded = true;
      tryDrawPoster();
    }
  };

  const totalStripePercent = stripes.reduce((sum, s) => sum + s.percent, 0) || 100;

  return (
    <div className="flex flex-col min-h-screen bg-[#F6F4F0] text-iris-dark-brown selection:bg-iris-gold/30">
      
      {/* Premium Subpage Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-iris-dark-brown px-6 md:px-12 h-16 border-b border-white/5 flex items-center justify-between text-white">
        <button 
          onClick={handleGoBack}
          className="flex items-center gap-2 text-white/70 hover:text-white transition-colors cursor-pointer text-xs font-bold tracking-widest uppercase"
        >
          <ArrowLeft size={16} className="text-iris-secondary" />
          返回主页 HOME
        </button>
        
        <div className="flex flex-col items-center">
          <h1 className="text-base font-black font-sans tracking-[0.4em] text-white">IRISLOOM</h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/iris-loom')}
            className="flex items-center gap-1.5 text-[11px] tracking-wider uppercase text-white/50 hover:text-white transition-colors"
          >
            <Monitor size={14} />
            切换为新版
          </button>
          <button
            onClick={() => setSubmissionOpen(true)}
            disabled={stripes.length === 0}
            className="px-4 py-1.5 bg-iris-primary text-white text-[10px] font-bold tracking-widest uppercase hover:bg-iris-gold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {mode === 'volunteer' ? '保存色卡' : '一键上传'}
          </button>
        </div>
      </nav>

      {/* Hero Accent Bar (Ethnic Rainbow Inspired Setup) */}
      <div className="h-[4px] w-full fixed top-16 left-0 right-0 z-40 bg-gradient-to-r from-[#5B4A9C] via-[#4A90D9] via-[#408C91] via-[#8A987F] via-[#A9803D] via-[#AD4C4E] to-[#C5B789]" />

      {/* Main Container */}
      <main className="flex-1 mt-20 p-6 md:p-12 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10">
        
        {/* Left column (7 spans on lg): Image Workspace & Cropping Workspace */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="relative bg-white p-6 md:p-8 border straight-border shadow-sm flex flex-col gap-6 transition-all duration-300 border-iris-secondary/20">
            {/* Mode Switcher */}
            <div className="flex border-b border-stone-100 pb-4">
              <div className="grid grid-cols-2 gap-1 w-full">
                <button
                  onClick={() => handleModeSwitch('demo')}
                  className={`py-2.5 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-1.5 ${
                    mode === 'demo'
                      ? 'bg-iris-dark-brown text-white shadow-sm'
                      : 'bg-stone-50 text-stone-500 hover:bg-stone-100'
                  }`}
                >
                  <Sparkle size={12} />
                  练习模式
                </button>
                <button
                  onClick={() => handleModeSwitch('volunteer')}
                  className={`py-2.5 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-1.5 ${
                    mode === 'volunteer'
                      ? 'bg-iris-primary text-white shadow-sm'
                      : 'bg-stone-50 text-stone-500 hover:bg-stone-100'
                  }`}
                >
                  <Palette size={12} />
                  志愿分析
                </button>
              </div>
            </div>

            {/* Demo Mode: single practice sample */}
            {mode === 'demo' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[9px] font-mono text-iris-primary font-bold tracking-widest uppercase block mb-1">STEP 1</span>
                    <h2 className="text-xl font-serif font-bold text-iris-dark-brown">裁切与提取</h2>
                  </div>
                  <span className="text-[9px] text-stone-400 bg-stone-100 px-2 py-1 tracking-wider">练习样例</span>
                </div>
                <button
                  onClick={() => {
                    setImageSrc(DEMO_SAMPLE.url);
                    setPaletteTitle(DEMO_SAMPLE.name + '提取色卡');
                  }}
                  className={`w-full p-2 border text-left flex flex-col gap-1 hover:border-iris-brand transition-all bg-stone-50 group hover:bg-stone-100/50 ${imageSrc === DEMO_SAMPLE.url ? 'border-iris-brand ring-1 ring-iris-brand/30 bg-stone-100/30' : 'border-iris-secondary/25'}`}
                >
                  <span className="text-[9px] font-bold tracking-wide truncate block text-iris-dark-brown/70 group-hover:text-iris-brand">{DEMO_SAMPLE.name}</span>
                  <div className="h-16 w-full overflow-hidden border border-black/5 bg-stone-200">
                    <img src={DEMO_SAMPLE.url} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                  </div>
                </button>
                <p className="text-[10px] text-stone-400 text-center">练习样例仅用于体验功能，不支持上传提交</p>
              </div>
            )}

            {/* Volunteer Mode: pick from DB images without color cards */}
            {mode === 'volunteer' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[9px] font-mono text-iris-primary font-bold tracking-widest uppercase block mb-1">STEP 1</span>
                    <h2 className="text-xl font-serif font-bold text-iris-dark-brown">选择待分析图像</h2>
                  </div>
                  <span className="text-[9px] text-iris-primary bg-iris-primary/10 px-2 py-1 tracking-wider">
                    {volunteerImages.length} 张待处理
                  </span>
                </div>

                {volunteerLoading ? (
                  <div className="flex items-center justify-center py-8 text-stone-400 text-xs">
                    <Loader2 size={16} className="animate-spin mr-2" />
                    加载中...
                  </div>
                ) : volunteerImages.length === 0 ? (
                  <div className="text-center py-8 text-stone-400 text-xs">
                    <Palette size={24} className="mx-auto mb-2 text-stone-300" />
                    <p>暂无色卡待补充的图像</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 max-h-[200px] overflow-y-auto pr-1">
                    {volunteerImages.map((img) => (
                      <button
                        key={img.image_id}
                        onClick={() => handleSelectVolunteerImage(img)}
                        className={`p-1.5 border text-left flex flex-col gap-1 hover:border-iris-primary transition-all bg-stone-50 group ${
                          volunteerImageId === img.image_id
                            ? 'border-iris-primary ring-1 ring-iris-primary/30 bg-iris-primary/5'
                            : 'border-iris-secondary/20'
                        }`}
                        title={img.description || img.title || ''}
                      >
                        <span className="text-[8px] font-bold tracking-wide truncate block text-iris-dark-brown/60">
                          {img.title || `图像 #${img.image_id}`}
                        </span>
                        <div className="h-10 w-full overflow-hidden border border-black/5 bg-stone-200">
                          <img
                            src={img.thumbnail_url || img.image_url}
                            alt=""
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                            loading="lazy"
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {volunteerImageId && (
                  <p className="text-[10px] text-iris-primary text-center">
                    已选择图像 #{volunteerImageId}，请在下方调整裁切区域后提取色卡
                  </p>
                )}
              </div>
            )}

            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileUpload}
            />

            {/* Clipper canvas viewport wrapper — click or drag to upload */}
            <div 
              className={`relative h-[410px] w-full bg-[#1C1A17] flex items-center justify-center overflow-hidden border transition-colors ${
                dragActive
                  ? 'border-iris-gold border-2 bg-[#2a2418]'
                  : 'border-iris-secondary/15'
              } ${!imageSrc ? 'cursor-pointer' : ''}`}
              onClick={() => { if (!imageSrc) fileInputRef.current?.click(); }}
              onDragOver={handleDragOver}
              onDragEnter={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {imageSrc ? (
                <div 
                  ref={workspaceRef}
                  className="relative select-none"
                >
                  <img 
                    src={imageSrc} 
                    alt="Source Workspace" 
                    className="max-h-[410px] max-w-full w-auto h-auto block select-none pointer-events-none opacity-80" 
                  />
                  
                  {/* Clipper Overlay Grid Box */}
                  <div 
                    style={{
                      left: `${cropX}%`,
                      top: `${cropY}%`,
                      width: `${cropW}%`,
                      height: `${cropH}%`
                    }}
                    onMouseDown={(e) => handleCropMouseDown(e, 'box')}
                    className="absolute border-2 border-dashed border-iris-gold bg-iris-gold/10 flex items-center justify-center cursor-move z-10"
                  >
                    {/* Visual Grid guidelines */}
                    <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-30 pointer-events-none">
                      <div className="border border-white/60"></div>
                      <div className="border border-white/60"></div>
                      <div className="border border-white/60"></div>
                      <div className="border border-white/60"></div>
                      <div className="border border-white/60"></div>
                      <div className="border border-white/60"></div>
                      <div className="border border-white/60"></div>
                      <div className="border border-white/60"></div>
                      <div className="border border-white/60"></div>
                    </div>

                    <div className="absolute top-2 left-2 bg-iris-gold text-white text-[8px] font-mono px-1.5 py-0.5 pointer-events-none uppercase tracking-widest font-bold shadow-sm">
                      裁切区域 ({cropW}×{cropH}%)
                    </div>

                    {/* Corner Drag Resizers (NW, NE, SW, SE) for complete layout flexibility */}
                    {/* NW Handle */}
                    <div 
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        handleCropMouseDown(e, 'nw');
                      }}
                      className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 bg-white border border-iris-gold cursor-nw-resize shadow-md hover:bg-iris-gold transition-colors"
                    />
                    {/* NE Handle */}
                    <div 
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        handleCropMouseDown(e, 'ne');
                      }}
                      className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-white border border-iris-gold cursor-ne-resize shadow-md hover:bg-iris-gold transition-colors"
                    />
                    {/* SW Handle */}
                    <div 
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        handleCropMouseDown(e, 'sw');
                      }}
                      className="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 bg-white border border-iris-gold cursor-sw-resize shadow-md hover:bg-iris-gold transition-colors"
                    />
                    {/* SE Handle */}
                    <div 
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        handleCropMouseDown(e, 'se');
                      }}
                      className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border border-iris-gold cursor-se-resize shadow-md hover:bg-iris-gold transition-colors"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center text-center gap-3 p-8 text-neutral-400 pointer-events-none">
                  <Upload size={36} className="text-neutral-500 animate-pulse" />
                  <p className="text-xs tracking-wider">点击此处或拖拽图片上传</p>
                </div>
              )}
            </div>
            
            <p className="text-[10px] text-iris-dark-brown/50 uppercase tracking-widest text-center leading-relaxed">
              拖拽移动区域，四角锚点缩放
            </p>
          </div>

          {/* Quick Technical Export Area */}
          <div className="bg-white p-6 md:p-8 border border-iris-secondary/20 straight-border shadow-sm">
            <div className="flex justify-between items-center mb-6">
              <div>
                <span className="text-[9px] font-mono text-iris-primary font-bold tracking-widest uppercase block mb-1">EXPORT</span>
                <h3 className="text-base font-serif font-bold">色卡配方导出</h3>
              </div>
              <div className="flex gap-2">
                {(['css', 'tailwind', 'json'] as const).map(fmt => (
                  <button
                    key={fmt}
                    onClick={() => setExportFormat(fmt)}
                    className={`px-3 py-1 text-[9px] font-bold tracking-widest uppercase transition-all ${exportFormat === fmt ? 'bg-iris-brand text-white' : 'bg-iris-secondary/10 hover:bg-iris-secondary/20 text-iris-dark-brown'}`}
                  >
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <pre className="p-4 bg-stone-900 text-[#dcdccc] rounded-none text-xs font-mono overflow-x-auto h-40 border border-black/20 leading-relaxed shadow-inner">
                {getExportCodeText()}
              </pre>
              <button
                onClick={handleCopyCode}
                className="absolute top-3 right-3 p-2 bg-[#FFF]/10 hover:bg-[#FFF]/20 border border-[#FFF]/15 text-white transition-colors flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider"
              >
                {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                {copied ? '已复制' : '复制配方'}
              </button>
            </div>
          </div>
        </div>

        {/* Right column (5 spans on lg): 1:1 Color Stripe Reconstruction & Exporter Preview */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <div className="bg-white p-6 md:p-8 border border-iris-secondary/20 straight-border shadow-sm flex flex-col gap-6">
            
            <div className="border-b border-stone-100 pb-4">
              <span className="text-[9px] font-mono text-iris-primary font-bold tracking-widest uppercase block mb-1">STEP 2</span>
              <h2 className="text-xl font-serif font-bold">色卡复刻</h2>
            </div>

            {/* Title adjust */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-bold tracking-widest text-[#B35433] uppercase">色卡主题标题</label>
              <input 
                type="text" 
                value={paletteTitle}
                onChange={(e) => setPaletteTitle(e.target.value)}
                maxLength={30}
                className="w-full px-3 py-2 border border-iris-secondary/30 straight-border text-xs focus:outline-none focus:border-iris-primary font-serif" 
              />
            </div>

            {/* Mode Switch Selection Panel */}
            <div className="grid grid-cols-3 gap-1 border border-iris-secondary/20 p-1 bg-stone-50">
              <button
                onClick={() => setVisualMode('composition')}
                className={`py-2 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center ${visualMode === 'composition' ? 'bg-iris-dark-brown text-white shadow-sm' : 'hover:bg-stone-200/50 text-iris-dark-brown/70'}`}
              >
                Composition
              </button>
              <button
                onClick={() => setVisualMode('digitized')}
                className={`py-2 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center ${visualMode === 'digitized' ? 'bg-iris-dark-brown text-white shadow-sm' : 'hover:bg-stone-200/50 text-[#B35433] font-bold'}`}
              >
                Digitized
              </button>
              <button
                onClick={() => {
                  // Save current state to undo history before clearing
                  if (columnsData.length > 0 && columnsData.some(col => col.length > 0)) {
                    setUndoHistory(prev => [...prev.slice(-19), columnsData.map(col => [...col])]);
                  }
                  setVisualMode('from_zero');
                  const emptyCols = Array.from({ length: wovenColumns }, () => []);
                  setColumnsData(emptyCols);
                  setStripes([]);
                  setActiveColumnIdx(0);
                }}
                className={`py-2 text-[10px] font-bold tracking-widest uppercase transition-all flex items-center justify-center ${visualMode === 'from_zero' ? 'bg-teal-800 text-white shadow-sm' : 'hover:bg-stone-200/50 text-teal-700 font-bold'}`}
              >
                From Zero
              </button>
            </div>

            {/* Split preview viewer based on selected Mode */}
            {/* Aspect ratio follows crop selection: cropW/cropH, clamped to [0.25, 4] */}
            <div className="grid grid-cols-2 gap-4" style={{ gridTemplateColumns: `1fr 1fr` }}>
              <div className="flex flex-col gap-2">
                <span className="text-[9px] font-mono text-iris-dark-brown/40 hover:text-iris-primary uppercase font-bold tracking-wider">
                  {visualMode === 'from_zero' ? '特写预览' : '参考原图'}
                </span>
                <div
                  className="w-full border border-iris-secondary/15 bg-stone-100 flex items-center justify-center overflow-hidden shadow-inner shrink-0 relative"
                  style={{ aspectRatio: `${Math.max(0.25, Math.min(4, cropW / Math.max(cropH, 1)))}` }}
                >
                  {closeupSrc ? (
                    <>
                    <img
                      src={closeupSrc}
                      alt={visualMode === 'from_zero' ? "Stripe closeup" : "Reference image"}
                      onClick={visualMode === 'from_zero' ? handleCloseupClick : undefined}
                      onMouseMove={visualMode === 'from_zero' ? handleMagnifierMove : undefined}
                      onMouseLeave={visualMode === 'from_zero' ? handleMagnifierLeave : undefined}
                      className={`w-full h-full transition-all ${
                        visualMode === 'from_zero'
                          ? 'object-cover cursor-crosshair hover:ring-2 hover:ring-iris-primary/40 active:ring-iris-primary/70'
                          : 'object-contain'
                      }`}
                      style={{ transform: `rotate(${rotationAngle}deg)` }}
                    />
                    {/* Magnifier zoom lens overlay — only in FROM ZERO mode */}
                    {visualMode === 'from_zero' && (
                    <AnimatePresence>
                    {magnifierPos.show && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        transition={{ duration: 0.15 }}
                        className="absolute pointer-events-none z-50"
                        style={{
                          left: magnifierPos.x + 20,
                          top: magnifierPos.y - 50,
                          transform: 'translate(0, 0)',
                        }}
                      >
                        {/* Magnifier circle */}
                        <div className="relative">
                          {/* Inner zoomed area — crosshair center = exact sample pixel */}
                          <div
                            className="w-[72px] h-[72px] rounded-full border-2 border-white/80 shadow-lg overflow-hidden"
                            style={{
                              backgroundColor: magnifierPos.pixelHex,
                              backgroundImage: closeupSrc ? `url(${closeupSrc})` : undefined,
                              backgroundSize: '400px 400px',
                              backgroundPosition: `${-(magnifierPos.x / (magnifierPos.refW || 300)) * 400 + 36}px ${-(magnifierPos.y / (magnifierPos.refH || 300)) * 400 + 36}px`,
                            }}
                          />
                          {/* Crosshair reticle — exact center of circle */}
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="w-[18px] h-[0.5px] bg-white/70" />
                            <div className="absolute w-[0.5px] h-[18px] bg-white/70" />
                          </div>
                          {/* Hex label below lens */}
                          <div
                            className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 bg-[#36271D]/90 text-white text-[9px] font-mono font-bold rounded shadow-md"
                          >
                            {magnifierPos.pixelHex}
                          </div>
                        </div>
                      </motion.div>
                    )}
                    </AnimatePresence>
                    )}
                    {/* Rotation handle — bottom-right grip for angle adjustment */}
                    {visualMode !== 'from_zero' && (
                      <div
                        className="absolute bottom-1 right-1 z-20 cursor-grab active:cursor-grabbing select-none group"
                        title={`拖动调整角度 (${Math.round(rotationAngle * 10) / 10}°)`}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          const startX = e.clientX;
                          const startRotation = rotationAngle;
                          const onMove = (moveE: PointerEvent) => {
                            const deltaX = moveE.clientX - startX;
                            let newRotation = startRotation + deltaX * 0.4;
                            // Strong 0° snap
                            if (Math.abs(newRotation) < 2.5) newRotation = 0;
                            newRotation = Math.max(-30, Math.min(30, newRotation));
                            setRotationAngle(newRotation);
                          };
                          const onUp = () => {
                            window.removeEventListener('pointermove', onMove);
                            window.removeEventListener('pointerup', onUp);
                            if (closeupSrc && (visualMode === 'composition' || visualMode === 'digitized')) {
                              extractColorsFromDetail(closeupSrc);
                            }
                          };
                          window.addEventListener('pointermove', onMove);
                          window.addEventListener('pointerup', onUp);
                        }}
                      >
                        <div className="w-6 h-6 rounded-full bg-iris-primary/70 border border-white/50 flex items-center justify-center shadow-md hover:bg-iris-primary transition-colors">
                          <RotateCw size={12} className="text-white" />
                        </div>
                        {/* Angle tooltip */}
                        <div className="absolute bottom-full right-0 mb-1 px-1.5 py-0.5 bg-[#36271D]/90 text-white text-[9px] font-mono rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                          {Math.round(rotationAngle * 10) / 10}°
                        </div>
                      </div>
                    )}
                    </>
                  ) : (
                    <div className="p-4 text-center text-[10px] text-stone-400">生成中...</div>
                  )}
                </div>
              </div>

              {/* Composition Matrix rendering or Fabric Weave Mockup rendering */}
              <div className="flex flex-col gap-2">
                <span className="text-[9px] font-mono text-[#B35433] uppercase font-bold tracking-wider">
                  {visualMode === 'composition' ? '色彩构成概括' : '数字化精细采样'}
                </span>
                
                <div
                  className="w-full border border-[#36271D]/15 bg-stone-100 flex overflow-hidden relative shadow-sm"
                  style={{ aspectRatio: `${Math.max(0.25, Math.min(4, cropW / Math.max(cropH, 1)))}` }}
                >
                  {stripes.length === 0 ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-xs text-stone-400 bg-stone-50/50">
                      <Palette size={24} className="text-stone-300 stroke-[1.5] mb-2" />
                      <p className="font-serif italic text-iris-dark-brown/60">当前色卡序列为空</p>
                      <p className="text-[10px] text-stone-400/80 mt-1">请点击左侧特写图上的任意位置精准吸色，开始搭建图案组合</p>
                    </div>
                  ) : visualMode === 'composition' ? (
                    // Mode A: Composition stripes display
                    <div className="w-full h-full flex flex-col">
                      {stripes.map((st) => (
                        <div
                          key={st.id}
                          style={{ height: `${(st.percent / totalStripePercent) * 100}%`, backgroundColor: st.hex }}
                          className="w-full transition-all group/bar relative flex items-center justify-between px-3"
                        >
                          <span className="text-[9px] font-bold font-sans text-white drop-shadow-md z-10 select-none hidden group-hover/bar:block uppercase">
                            {st.name} {Math.round((st.percent / totalStripePercent) * 100)}%
                          </span>
                          <span className="text-[8px] font-mono text-white/90 drop-shadow-md z-10 select-none hidden group-hover/bar:block">
                            {st.hex}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    // Mode B & C: Digitized folk pattern simulated weaving (1/2/3 panels, straight look)
                    <div className="w-full h-full flex bg-[#F9F6F0]">
                      {Array.from({ length: wovenColumns }).map((_, colIdx) => {
                        const colStripes = columnsData[colIdx] || stripes;
                        const colTotalStripePercent = colStripes.reduce((sum, s) => sum + s.percent, 0) || 100;
                        return (
                          <div 
                             key={colIdx} 
                             style={{ 
                               width: `${100 / wovenColumns}%`
                             }}
                            className="h-full flex flex-col transition-all relative"
                          >
                            {/* Repeated sequences based on pattern density */}
                            {Array.from({ length: stripeRepeats }).map((_, repIdx) => (
                              <React.Fragment key={repIdx}>
                                {colStripes.map((stripe) => {
                                  return (
                                    <div
                                      key={`${repIdx}-${stripe.id}`}
                                      style={{ 
                                        height: `${((stripe.percent / colTotalStripePercent) * 100) / stripeRepeats}%`, 
                                        backgroundColor: stripe.hex 
                                      }}
                                      className="w-full relative shadow-[inset_0_-0.5px_0_rgba(0,0,0,0.1)] transition-colors group/woven"
                                    >
                                      <div className="absolute inset-0 opacity-0 hover:opacity-100 bg-black/10 transition-opacity flex items-center justify-center pointer-events-none">
                                        <span className="text-[7px] text-white font-mono scale-90">{stripe.hex}</span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </React.Fragment>
                            ))}
                            {/* Visual vertical stitch alignment indicator */}
                            {colIdx > 0 && (
                              <div className="absolute top-0 bottom-0 left-0 w-[1.5px] border-l border-dashed border-white/40 z-20" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Conditional controls desk purely for Digitized Mode */}
            {visualMode === 'digitized' && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="bg-amber-50/40 p-4 border border-amber-900/10 flex flex-col gap-3 rounded-none"
              >
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold text-iris-gold tracking-widest uppercase flex items-center gap-1">
                    <Sparkle size={12} />
                    数字化色卡配置
                  </span>
                </div>

                <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between border-b border-stone-200/40 pb-2">
                  {/* Column counts: Multi-panel woven design of 1, 2, or 3 panels */}
                  <div className="flex flex-col gap-1 w-full">
                    <label className="text-[9px] font-bold text-iris-dark-brown/65">色彩并列列数</label>
                    <div className="grid grid-cols-3 gap-1">
                      {([1, 2, 3] as const).map(colsCount => (
                        <button
                          key={colsCount}
                          onClick={() => setWovenColumns(colsCount)}
                          className={`py-1 text-xs font-mono font-bold transition-all ${wovenColumns === colsCount ? 'bg-iris-gold text-white' : 'bg-white border border-stone-200 hover:bg-stone-50'}`}
                        >
                          {colsCount} 列
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 mt-1">
                  <div className="flex justify-between items-center text-[9px] font-bold text-iris-dark-brown/65">
                    <span>循环次数</span>
                    <span className="font-mono">{stripeRepeats} 组循环</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="8"
                    value={stripeRepeats}
                    onChange={(e) => setStripeRepeats(parseInt(e.target.value))}
                    className="accent-iris-gold h-1 cursor-ew-resize bg-stone-200"
                  />
                </div>
              </motion.div>
            )}

            {/* ===== FROM ZERO 控制面板 ===== */}
            {visualMode === 'from_zero' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="bg-teal-50/40 p-4 border border-teal-900/10 flex flex-col gap-3 rounded-none"
              >
                {/* 标题栏：左侧标题，右侧操作图标 */}
                <div className="flex justify-between items-center -mx-4 -mt-4 px-4 py-2.5 border-b border-teal-900/10">
                  <span className="text-[10px] font-bold text-teal-800 tracking-widest uppercase flex items-center gap-1.5">
                    <Sparkles size={12} className="text-teal-600" />
                    FROM ZERO
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={handleUndo}
                      className="p-1 rounded text-stone-500 hover:text-stone-700 hover:bg-stone-100 transition-colors"
                      title="撤回"
                    >
                      <Undo2 size={14} />
                    </button>
                    <button
                      onClick={handleClearStripes}
                      className="p-1 rounded text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                      title="清空当前列"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* 列数选择 */}
                <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between">
                  <div className="flex flex-col gap-1 w-full">
                    <label className="text-[9px] font-bold text-teal-800">色彩排布列数</label>
                    <div className="grid grid-cols-3 gap-1">
                      {([1, 2, 3] as const).map(colsCount => (
                        <button
                          key={colsCount}
                          onClick={() => setWovenColumns(colsCount)}
                          className={`py-1 text-xs font-mono font-bold transition-all ${wovenColumns === colsCount ? 'bg-teal-800 text-white' : 'bg-white border border-stone-200 hover:bg-stone-50 text-stone-600'}`}
                        >
                          {colsCount} 列
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 循环组数 */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center text-[9px] font-bold text-teal-800">
                    <span>循环组数</span>
                    <span className="font-mono text-teal-800">{stripeRepeats} 次循环</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="8"
                    value={stripeRepeats}
                    onChange={(e) => setStripeRepeats(parseInt(e.target.value))}
                    className="accent-teal-700 h-1 cursor-ew-resize bg-stone-200"
                  />
                </div>

                {/* 当前编辑列选择（多列时显示） */}
                {wovenColumns > 1 && (
                  <div className="grid grid-cols-3 gap-1 pt-2 border-t border-teal-900/10">
                    {columnsData.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setActiveColumnIdx(idx);
                          setStripes(columnsData[idx] || []);
                        }}
                        className={`py-2 text-[11px] font-mono font-bold transition-all ${
                          activeColumnIdx === idx
                            ? 'bg-teal-800 text-white'
                            : 'bg-white border border-stone-200 hover:bg-stone-50 text-stone-600'
                        }`}
                      >
                        {['左', '中', '右'][idx]}
                      </button>
                    ))}
                    <span className="col-span-3 text-[9px] text-stone-400 text-right mt-0.5">
                      {stripes.length} 个色块
                    </span>
                  </div>
                )}
              </motion.div>
            )}

            {/* Generalization vs simulation slider */}
            {visualMode !== 'from_zero' && (
              <div className="bg-[#FAF9F6] border border-stone-200/60 p-3.5 flex flex-col gap-2 mt-2 rounded-sm">
                <div className="flex justify-between items-center text-xs font-bold text-iris-dark-brown/95">
                  <span className="flex items-center gap-1.5">
                    <Sliders size={13} className="text-iris-secondary" />
                    <span>概括度</span>
                  </span>
                  <span className="font-mono text-iris-secondary text-xs">
                    {generalizeLevel}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={generalizeLevel}
                  onChange={(e) => setGeneralizeLevel(parseInt(e.target.value))}
                  className="accent-iris-secondary h-1 cursor-ew-resize bg-stone-200 w-full"
                />
              </div>
            )}

            {/* Proportional Color Adjuster Desk */}
            <div className="border-t border-iris-secondary/15 pt-5 flex flex-col gap-4">
              <div className="flex justify-between items-center">
                <h3 className="text-xs font-bold tracking-wider uppercase text-iris-dark-brown">
                  {visualMode === 'composition' ? '色彩构成比例微调' : visualMode === 'from_zero' ? '色彩宽度校准' : '色卡配比'}
                </h3>
                <button 
                  onClick={handleAddStripe}
                  className="px-2 py-1 bg-iris-secondary/10 hover:bg-iris-secondary/20 transition-colors border border-iris-secondary/20 text-[9px] font-bold uppercase tracking-widest flex items-center gap-1"
                >
                  <Plus size={12} /> 添加色块
                </button>
              </div>

              {/* Optional Panel/Column Selector when multiple columns exist in Digitized or From Zero modes */}
              {visualMode !== 'composition' && wovenColumns > 1 && (
                <div className="flex bg-stone-100 p-1 border border-stone-200 justify-between items-center -mt-1 shadow-inner">
                  <span className="text-[10px] font-bold text-iris-dark-brown/70 ml-2 tracking-wide uppercase flex items-center gap-1.5 font-mono">
                    <span className="w-1.5 h-1.5 bg-[#7B6637] rounded-full animate-pulse" />
                    当前编辑
                  </span>
                  <div className="flex bg-white shadow-sm border border-stone-200">
                    {Array.from({ length: wovenColumns }).map((_, colIdx) => {
                      const label = wovenColumns === 3 
                        ? (colIdx === 0 ? "左" : colIdx === 1 ? "中" : "右")
                        : (colIdx === 0 ? "左" : "右");
                      const isActive = colIdx === activeColumnIdx;
                      return (
                        <button
                          key={colIdx}
                          onClick={() => {
                            setActiveColumnIdx(colIdx);
                            if (columnsData[colIdx]) {
                              setStripes(columnsData[colIdx]);
                            }
                          }}
                          className={`px-3 py-1 text-xs font-bold transition-all ${
                            isActive 
                              ? 'bg-amber-800 text-white shadow-md' 
                              : 'text-stone-600 hover:bg-stone-50'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Dynamic Grid Swatches & Inline Adjuster Desk replacing redundant slides */}
              <div className="flex flex-col gap-4">
                {stripes.length === 0 ? (
                  <div className="text-center py-6 text-xs text-stone-400 font-serif italic">
                    无色块，请点击左上图提取或点击右上角添加。
                  </div>
                ) : (() => {
                  const activeStripeId = selectedStripeId || stripes[0]?.id || null;
                  const activeIndex = stripes.findIndex(s => s.id === activeStripeId);
                  const activeStripe = stripes[activeIndex];
                  
                  return (
                    <div className="flex flex-col gap-4 animate-fade-in">
                      {/* Swatches Grid */}
                      <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-1 border border-stone-200 p-2 bg-stone-50/40">
                        {stripes.map((stripe) => {
                          const isActive = stripe.id === activeStripeId;
                          // Choose readable percentage color depending on luminance of the stripe hex
                          const r = parseInt(stripe.hex.substring(1, 3), 16) || 0;
                          const g = parseInt(stripe.hex.substring(3, 5), 16) || 0;
                          const b = parseInt(stripe.hex.substring(5, 7), 16) || 0;
                          const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                          const textCol = luminance > 145 ? 'text-neutral-900 border-neutral-300' : 'text-white border-white/20';

                          const isBrushTarget = brushSourceId && brushSourceId !== stripe.id;

                          return (
                            <button
                              key={stripe.id}
                              onClick={() => {
                                if (brushSourceId && brushSourceId !== stripe.id) {
                                  // Brush mode: copy hex and name from source to target
                                  const source = stripes.find(s => s.id === brushSourceId);
                                  if (source) {
                                    const targetIdx = stripes.findIndex(s => s.id === stripe.id);
                                    if (targetIdx >= 0) {
                                      handleStripeColorChange(targetIdx, source.hex);
                                      handleStripeNameChange(targetIdx, source.name);
                                    }
                                  }
                                  setBrushSourceId(null);
                                } else {
                                  setSelectedStripeId(stripe.id);
                                }
                              }}
                              className={`relative aspect-square flex items-center justify-center border cursor-pointer select-none transition-all ${
                                isActive 
                                  ? 'ring-2 ring-iris-primary ring-offset-1 border-transparent scale-105 shadow-md z-10' 
                                  : isBrushTarget
                                    ? 'border-iris-primary/60 hover:ring-2 hover:ring-iris-primary/40 animate-pulse'
                                    : 'border-stone-200/60 hover:scale-102 hover:shadow-sm'
                              }`}
                              style={{ backgroundColor: stripe.hex }}
                              title={brushSourceId && brushSourceId !== stripe.id ? `点击同化为此色: ${stripes.find(s => s.id === brushSourceId)?.name}` : `${stripe.name} (${stripe.hex}) - 点击微调配比`}
                            >
                              <span className={`text-[9px] font-bold font-mono px-1 py-0.5 rounded backdrop-blur-[1px] bg-black/10 shadow-sm ${textCol}`}>
                                {Math.round((stripe.percent / totalStripePercent) * 100)}%
                              </span>
                              {isBrushTarget && (
                                <div className="absolute -top-1 -right-1 w-4 h-4 bg-iris-primary rounded-full flex items-center justify-center shadow-sm">
                                  <Paintbrush size={8} className="text-white" />
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected Swatch Details Card */}
                      {activeStripe && (
                        <div className="bg-[#FAF9F6] p-4.5 border border-iris-secondary/15 flex flex-col gap-3.5 shadow-sm">
                          <div className="flex justify-between items-start gap-4">
                            <div className="flex items-center gap-3">
                              {/* Big Interactive swatch with color picker overlay */}
                              <div 
                                className="relative w-12 h-12 border border-black/15 group shadow-sm shrink-0 cursor-pointer"
                                style={{ backgroundColor: activeStripe.hex }}
                              >
                                <input 
                                  type="color" 
                                  value={activeStripe.hex} 
                                  onChange={(e) => handleStripeColorChange(activeIndex, e.target.value)}
                                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" 
                                />
                                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[8px] font-sans font-bold text-white leading-none text-center pointer-events-none p-0.5">
                                  选色
                                </div>
                              </div>

                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-[8px] font-mono text-[#7B6637] font-bold tracking-widest uppercase">名称</span>
                                  <span className="text-[9px] font-mono text-stone-400 bg-stone-100 px-1 py-0.2">{activeStripe.hex}</span>
                                </div>
                                <input 
                                  type="text" 
                                  value={activeStripe.name} 
                                  onChange={(e) => handleStripeNameChange(activeIndex, e.target.value)}
                                  placeholder="色彩名称"
                                  className="text-sm font-serif font-bold text-iris-dark-brown bg-transparent border-b border-dashed border-iris-secondary/40 outline-none focus:border-iris-primary pb-0.5 w-44"
                                />
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-2">
                              <button
                                onClick={() => {
                                  if (brushSourceId === activeStripe.id) {
                                    setBrushSourceId(null);
                                  } else {
                                    setBrushSourceId(activeStripe.id);
                                  }
                                }}
                                className={`p-2 border transition-all shadow-sm rounded-full ${
                                  brushSourceId === activeStripe.id
                                    ? 'text-white bg-iris-primary border-iris-primary'
                                    : 'text-iris-primary hover:text-white hover:bg-iris-primary border-iris-primary/30 bg-iris-primary/5'
                                }`}
                                title={brushSourceId === activeStripe.id ? '取消格式刷' : '设为格式刷（点击其他色块同化）'}
                              >
                                <Paintbrush size={14} />
                              </button>
                              <button
                                onClick={() => {
                                  handleDeleteStripe(activeStripe.id);
                                  setSelectedStripeId(null);
                                  setBrushSourceId(null);
                                }}
                                className="p-2 text-red-700 hover:text-white hover:bg-red-700 border border-red-200 bg-red-50/50 transition-all shadow-sm rounded-full"
                                title="删除"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Slider control */}
                          <div className="flex items-center gap-3 bg-white p-2.5 border border-stone-200/60 shadow-inner">
                              <span className="text-[9px] text-iris-dark-brown font-mono font-bold uppercase tracking-wider shrink-0">
                              占比系数
                            </span>
                            <input 
                              type="range"
                              min="0"
                              max="200"
                              value={Math.round((activeStripe.coefficient ?? 1.0) * 100)}
                              onChange={(e) => handleStripeCoefficientChange(activeIndex, parseInt(e.target.value))}
                              className="flex-1 accent-iris-primary h-1 cursor-ew-resize bg-stone-200"
                            />
                            <span className="text-xs font-mono font-bold text-[#b35433] w-12 text-right shrink-0">
                              {Math.round((activeStripe.coefficient ?? 1.0) * 100)}%
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Poster Downloader Action Panel */}
            <div className="border-t border-iris-secondary/15 pt-5 flex flex-col gap-3">
              <button 
                onClick={handleDownloadPngCard}
                className="w-full py-4.5 bg-iris-dark-brown hover:bg-iris-gold text-white text-xs font-bold tracking-[0.3em] uppercase transition-all duration-300 flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Download size={14} />
                下载色卡海报 (PNG)
              </button>
              
              <p className="text-[9px] text-center text-iris-dark-brown/40 uppercase tracking-widest leading-relaxed">
                顶部含经典彩虹织物色带，适配展陈或印刷
              </p>
            </div>

          </div>
        </div>

      </main>

      {/* Retro aesthetic footnote */}
      <footer className="py-10 bg-iris-dark-brown/5 border-t border-iris-secondary/10 mt-12 text-center text-[10px] tracking-widest text-[#7B6637]/60">
        <p>IRISLOOM DIGITAL RECONSTRUCTION SYSTEM · 数据库概论（实验）期末工程 · 荧光小鼠工作室</p>
      </footer>

      {/* Submission Modal */}
      <SubmissionModal
        isOpen={submissionOpen}
        onClose={() => setSubmissionOpen(false)}
        imageSrc={imageSrc}
        closeupSrc={closeupSrc}
        stripes={stripes.map(s => ({
          r: parseInt(s.hex.substring(1, 3), 16) || 0,
          g: parseInt(s.hex.substring(3, 5), 16) || 0,
          b: parseInt(s.hex.substring(5, 7), 16) || 0,
          ratio: s.percent,
          name: s.name,
        }))}
        paletteTitle={paletteTitle}
        cropX={cropX}
        cropY={cropY}
        cropW={cropW}
        cropH={cropH}
        volunteerImageId={mode === 'volunteer' ? volunteerImageId : null}
        onSuccess={() => {
          if (mode === 'volunteer') {
            triggerToast('色卡已保存至原图像！');
            // Refresh volunteer list
            setVolunteerImages(prev => prev.filter(img => img.image_id !== volunteerImageId));
            setVolunteerImageId(null);
            setImageSrc(null);
            setStripes([]);
            setCloseupSrc('');
          } else {
            triggerToast('提交成功！');
          }
        }}
      />

      {/* Global Toast Portal */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 20, x: '-50%' }}
            className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 bg-[#36271D] text-[#FFF] text-xs font-serif shadow-2xl tracking-wider straight-border border-iris-secondary/20 flex items-center gap-2 animate-pulse"
          >
            <Sparkles size={14} className="text-iris-secondary" />
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};
