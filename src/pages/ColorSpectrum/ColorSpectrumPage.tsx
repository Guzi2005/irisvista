import React, { useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { CHINESE_COLOR_DICT } from '@/src/utils/chineseColorDict';

interface ColorEntry {
  hex: string;
  name: string;
}

const colors: ColorEntry[] = CHINESE_COLOR_DICT.map((c: any) => ({
  hex: '#' + c.hex,
  name: c.name,
}));

function hex2rgb(h: string): [number, number, number] {
  try {
    const v = parseInt(h.slice(1), 16);
    if (isNaN(v)) return [128, 128, 128];
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  } catch {
    return [128, 128, 128];
  }
}

export const ColorSpectrumPage: React.FC = () => {
  const navigate = useNavigate();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);
  const hexRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);

  const stateRef = useRef({
    angle: 0,
    target: 0,
    raf: 0,
    resizeObs: null as ResizeObserver | null,
    inited: false,
    // Spin state
    spinning: false,
    spinStart: 0,
    spinDuration: 0,
    spinTarget: 0,
    spinStartAngle: 0,
    // Smooth background color (lerp to avoid flicker)
    bgR: 10,
    bgG: 10,
    bgB: 18,
  });

  const [copied, setCopied] = React.useState(false);

  const copyToClipboard = useCallback((text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const s = stateRef.current;
    const dA = (2 * Math.PI) / colors.length;
    let W = 0, H = 0;

    function resize() {
      const rect = wrap.getBoundingClientRect();
      W = Math.floor(rect.width);
      H = Math.floor(rect.height);
      const dpr = window.devicePixelRatio || 1;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Init sizing
    resize();
    if (s.resizeObs) s.resizeObs.disconnect();
    s.resizeObs = new ResizeObserver(resize);
    s.resizeObs.observe(wrap);

    // Wheel rotation
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      s.target += Math.sign(e.deltaY) * dA;
    };
    wrap.addEventListener('wheel', onWheel, { passive: false });

    // Drag (with click detection for spin)
    let dragging = false, dragStartX = 0, dragAngStart = 0, dragStartTime = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      dragStartX = e.clientX;
      dragStartTime = Date.now();
      dragAngStart = s.target;
      wrap.style.cursor = 'grabbing';
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      s.target = dragAngStart + (e.clientX - dragStartX) * 0.005;
    };
    const onUp = () => {
      const dt = Date.now() - dragStartTime;
      const dx = Math.abs(s.target - dragAngStart);
      const wasTap = !dragging ? false : dt < 180 && dx < dA * 0.5;
      dragging = false;
      wrap.style.cursor = s.spinning ? 'pointer' : 'grab';

      if (wasTap && !s.spinning) {
        // Spin the wheel!
        const extraRounds = 3 + Math.floor(Math.random() * 4); // 3~6 full rounds
        const randomIdx = Math.floor(Math.random() * colors.length);
        const finalAngle = extraRounds * 2 * Math.PI + randomIdx * dA;
        s.spinTarget = s.target + finalAngle;
        s.spinStartAngle = s.angle;
        s.spinStart = performance.now();
        s.spinDuration = 1800 + Math.random() * 600; // 1.8~2.4s
        s.spinning = true;
        wrap.style.cursor = 'pointer';
      }
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);

    // Offscreen canvas cache
    let offscreen = document.createElement('canvas');

    function frame() {
      try {
        // Spin easing: cubic ease-out
        if (s.spinning) {
          const elapsed = performance.now() - s.spinStart;
          const t = Math.min(elapsed / s.spinDuration, 1);
          // easeOutCubic: 1 - (1-t)^3
          const eased = 1 - Math.pow(1 - t, 3);
          s.target = s.spinStartAngle + (s.spinTarget - s.spinStartAngle) * eased;
          if (t >= 1) {
            s.target = s.spinTarget;
            s.spinning = false;
            if (!dragging) wrap.style.cursor = 'grab';
          }
        }

        s.angle += (s.target - s.angle) * 0.1;
        if (W < 1 || H < 1) {
          s.raf = requestAnimationFrame(frame);
          return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, W, H);

        const cx = W / 2;
        const cy = H * 1.55;
        const or = H * 1.45;
        const band = H * 0.48;
        const ir = or - band;
        const gap = 0;

        const topAngle = -Math.PI / 2;
        const normAngle =
          ((topAngle - s.angle) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        const topIdx = Math.floor(normAngle / dA) % colors.length;
        const topColor = colors[topIdx];
        const [cR, cG, cB] = topColor ? hex2rgb(topColor.hex) : [10, 10, 18];

        // Background — lerp for smooth transition (epilepsy-friendly)
        const bgLerpSpeed = s.spinning ? 0.08 : 0.25;
        s.bgR += (cR - s.bgR) * bgLerpSpeed;
        s.bgG += (cG - s.bgG) * bgLerpSpeed;
        s.bgB += (cB - s.bgB) * bgLerpSpeed;
        const br = Math.round(s.bgR), bg = Math.round(s.bgG), bb = Math.round(s.bgB);
        ctx.fillStyle = `rgb(${br},${bg},${bb})`;
        ctx.fillRect(0, 0, W, H);

        const lum = 0.299 * br + 0.587 * bg + 0.114 * bb;

        // Draw sectors to offscreen
        if (offscreen.width !== W || offscreen.height !== H) {
          offscreen.width = W;
          offscreen.height = H;
        }
        const octx = offscreen.getContext('2d');
        if (!octx) return;
        octx.clearRect(0, 0, W, H);
        octx.save();
        octx.translate(cx, cy);

        for (let i = 0; i < colors.length; i++) {
          const a0 = s.angle + i * dA;
          const a1 = a0 + dA - gap;
          const [r, g, b] = hex2rgb(colors[i].hex);
          octx.beginPath();
          octx.arc(0, 0, or - gap / 2, a0, a1);
          octx.arc(0, 0, ir + gap / 2, a1, a0, true);
          octx.closePath();
          octx.fillStyle = `rgb(${r},${g},${b})`;
          octx.fill();
          octx.strokeStyle = 'rgba(0,0,0,0.15)';
          octx.lineWidth = 0.8;
          octx.stroke();
        }
        octx.restore();

        // Horizontal fade mask
        const fadeW = Math.max(W * 0.08, 40);
        const maskGrad = ctx.createLinearGradient(0, 0, W, 0);
        maskGrad.addColorStop(0, 'rgba(255,255,255,0)');
        maskGrad.addColorStop(fadeW / W, 'rgba(255,255,255,1)');
        maskGrad.addColorStop(1 - fadeW / W, 'rgba(255,255,255,1)');
        maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.drawImage(offscreen, 0, 0);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = maskGrad;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';

        // Pointer triangle (pointing upward)
        const ptrX = cx;
        const ptrY = cy - or + 4;
        ctx.beginPath();
        ctx.moveTo(ptrX, ptrY + 16);
        ctx.lineTo(ptrX - 10, ptrY);
        ctx.lineTo(ptrX + 10, ptrY);
        ctx.closePath();
        ctx.fillStyle = lum > 140 ? '#111' : '#fff';
        ctx.fill();
        ctx.strokeStyle = s.spinning
          ? `hsl(${(performance.now() * 0.3) % 360}, 60%, 55%)`
          : `rgb(${br},${bg},${bb})`;
        ctx.lineWidth = s.spinning ? 2.5 : 2;
        ctx.stroke();

        // Update DOM labels
        const nameEl = nameRef.current;
        const hexEl = hexRef.current;
        if (topColor && nameEl && hexEl) {
          const txtColor = lum > 140 ? '#1a1a2e' : 'rgba(255,255,255,0.95)';
          const subColor = lum > 140 ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.5)';
          nameEl.textContent = topColor.name;
          nameEl.style.color = txtColor;
          nameEl.style.textShadow =
            lum > 140
              ? '0 0 12px rgba(255,255,255,0.4)'
              : '0 0 12px rgba(0,0,0,0.4)';
          hexEl.textContent = topColor.hex;
          hexEl.style.color = subColor;
        }

        s.raf = requestAnimationFrame(frame);
      } catch (e) {
        console.warn('[Spectrum] frame error:', e);
        s.raf = requestAnimationFrame(frame);
      }
    }

    if (s.raf) cancelAnimationFrame(s.raf);
    s.raf = requestAnimationFrame(frame);

    // Hint fade
    const hint = hintRef.current;
    if (hint) {
      hint.style.opacity = '1';
      setTimeout(() => {
        if (hint) hint.style.opacity = '0';
      }, 6000);
    }

    return () => {
      if (s.raf) cancelAnimationFrame(s.raf);
      if (s.resizeObs) s.resizeObs.disconnect();
      wrap.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <div className="h-screen w-screen bg-[#0a0a0f] overflow-hidden relative flex flex-col">
      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between px-6 py-4 pointer-events-none">
        <button
          onClick={() => navigate('/')}
          className="pointer-events-auto flex items-center gap-2 text-white/40 hover:text-white transition-colors"
        >
          <ArrowLeft size={16} />
          <span className="text-[11px] font-bold tracking-widest uppercase">返回</span>
        </button>
        <div className="text-[10px] text-white/20 tracking-[0.2em] uppercase font-mono">
          国色光谱 · {colors.length} 种中国传统色
        </div>
      </div>

      {/* Canvas wrap — 全屏画布，色环顶部完整显示 */}
      <div
        ref={wrapRef}
        className="flex-1 relative cursor-grab active:cursor-grabbing select-none"
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
        />

        {/* Hint */}
        <div
          ref={hintRef}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[11px] text-white/15 tracking-[0.15em] pointer-events-none transition-opacity duration-800"
        >
          滚轮旋转浏览 · 拖拽自由探索 · 点击转转盘
        </div>

        {/* Color labels */}
        <div className="absolute left-1/2 top-[78%] -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none z-20">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
          >
            <div
              ref={nameRef}
              onClick={(e) => {
                e.stopPropagation();
                const t = nameRef.current?.textContent;
                if (t) copyToClipboard(t);
              }}
              className="font-serif text-[42px] md:text-[56px] font-bold tracking-[8px] cursor-pointer pointer-events-auto inline-block px-4 py-1 rounded transition-colors hover:bg-white/10"
              style={{
                fontFamily:
                  "'Source Han Serif SC','Noto Serif SC','STSong','SimSun','宋体',serif",
              }}
            />
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5 }}
          >
            <div
              ref={hexRef}
              onClick={(e) => {
                e.stopPropagation();
                const t = hexRef.current?.textContent;
                if (t) copyToClipboard(t);
              }}
              className="font-mono text-lg md:text-xl mt-2 cursor-pointer pointer-events-auto inline-block px-3 py-0.5 rounded transition-colors hover:bg-white/10"
              style={{
                fontFamily:
                  "'Source Han Serif SC','Noto Serif SC','STSong','SimSun','宋体',monospace",
              }}
            />
          </motion.div>

          {/* Copy feedback */}
          {copied && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-white/60"
            >
              <Check size={12} />
              <span>已复制到剪贴板</span>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
