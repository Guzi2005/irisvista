import React, { useEffect, useState } from 'react';
import { Search, ChevronDown } from 'lucide-react';
import { motion, useScroll, useTransform, animate } from 'framer-motion';
import { supabase } from '@/src/lib/supabase';

const Counter = ({ value, duration = 2 }: { value: number; duration?: number }) => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const controls = animate(0, value, {
      duration: duration,
      onUpdate: (latest) => setCount(Math.floor(latest)),
      ease: "easeOut",
    });
    return () => controls.stop();
  }, [value, duration]);

  return <>{count.toLocaleString()}</>;
};

type HeroMode = 'desktop' | 'cover' | 'compact';

export const HeroSection = ({
  mode = 'desktop',
  onEnter,
}: {
  mode?: HeroMode;
  onEnter?: () => void;
}) => {
  const { scrollY } = useScroll();
  const parallax = mode === 'desktop';
  const touchStart = React.useRef<{ x: number; y: number } | null>(null);

  const tryEnter = () => {
    if (mode === 'cover') onEnter?.();
  };

  const y1 = useTransform(scrollY, [0, 1000], [0, 500]);
  const titleY = useTransform(scrollY, [0, 800], [0, -400]);
  const statsY = useTransform(scrollY, [0, 700], [0, -200]);
  const lineY = useTransform(scrollY, [0, 750], [0, -300]);
  const subtitleY = useTransform(scrollY, [0, 850], [0, -250]);
  const lineWidth = useTransform(scrollY, [0, 300], [600, 200]);

  const opacity = useTransform(scrollY, [0, 1000], [1, 0]);
  const scale = useTransform(scrollY, [0, 1000], [1, 0.75]);
  const contentOpacity = useTransform(scrollY, [0, 700], [1, 0]);
  const blur = useTransform(scrollY, [0, 800], [0, 10]);

  const bgColor = useTransform(
    scrollY,
    [200, 1000],
    ['#1a1511', '#2a2018']
  );

  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const handleMouseMove = (e: React.MouseEvent) => {
    const { clientX, clientY } = e;
    const { innerWidth, innerHeight } = window;
    setMousePos({
      x: (clientX / innerWidth) * 100,
      y: (clientY / innerHeight) * 100
    });
  };

  const bgImages = [
    "/hero_bg.webp",
    "/hero_bg_p2.webp",
    "/hero_bg_p3.webp",
    "/hero_bg_p4.webp"
  ];
  const [currentBgIdx, setCurrentBgIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentBgIdx((prev) => (prev + 1) % bgImages.length);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Fetch stats from Supabase
  const [stats, setStats] = useState({ photos: 0, palettes: 0, regions: 0 });

  useEffect(() => {
    async function fetchStats() {
      try {
        const [photosRes, palettesRes, regionsRes] = await Promise.all([
          // Photos: count parent images (not child/sub-images)
          supabase.from('images').select('image_id', { count: 'exact', head: true }).is('parent_id', null),
          // Palettes: count images that have extracted stripes_data
          supabase.from('images').select('image_id', { count: 'exact', head: true }).not('stripes_data', 'is', null),
          // Regions: count top-level regions
          supabase.from('regions').select('region_id', { count: 'exact', head: true }).is('parent_region_id', null),
        ]);
        setStats({
          photos: photosRes.count ?? 0,
          palettes: palettesRes.count ?? 0,
          regions: regionsRes.count ?? 0,
        });
      } catch {
        // Keep defaults on error
      }
    }
    fetchStats();
  }, []);

  const rainbowColors = ['#FF0000', '#FF7F00', '#FFFF00', '#00FF00', '#0000FF', '#4B0082', '#8B00FF'];
  const tibetanColors = ['#AD4C4E', '#A9803D', '#8A987F', '#408C91', '#4A90D9', '#5B4A9C', '#C5B789'];

  const lerpColor = (a: string, b: string, amount: number) => {
    try {
      const ah = parseInt(a.replace(/#/g, ''), 16);
      const bh = parseInt(b.replace(/#/g, ''), 16);
      const ar = ah >> 16, ag = (ah >> 8) & 0xff, ab = ah & 0xff;
      const br = bh >> 16, bg = (bh >> 8) & 0xff, bb = bh & 0xff;
      const r = Math.round(ar + (br - ar) * amount);
      const g = Math.round(ag + (bg - ag) * amount);
      const b_val = Math.round(ab + (bb - ab) * amount);
      return `#${((1 << 24) + (r << 16) + (g << 8) + b_val).toString(16).slice(1)}`;
    } catch {
      return a;
    }
  };

  const mixedColors = rainbowColors.map((c, i) => lerpColor(c, tibetanColors[i], 0.82 + (mousePos.x / 100) * 0.18));

  return (
    <motion.section
      onMouseMove={handleMouseMove}
      onClick={tryEnter}
      onTouchStart={(e) => {
        const t = e.changedTouches[0];
        touchStart.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        if (mode !== 'cover' || !touchStart.current) return;
        const t = e.changedTouches[0];
        const dx = Math.abs(t.clientX - touchStart.current.x);
        const dy = Math.abs(t.clientY - touchStart.current.y);
        touchStart.current = null;
        if (dx < 12 && dy < 12) onEnter?.();
      }}
      style={{ backgroundColor: parallax ? bgColor : '#1a1511' }}
      className="relative h-full w-full flex items-center justify-center overflow-hidden text-white cursor-pointer md:cursor-default"
    >
      {/* Layer 0 — Full‑screen blurred background (deepest, fills all gaps) */}
      <div className="absolute inset-0 z-0 select-none pointer-events-none">
        {bgImages.map((src, idx) => {
          const isActive = idx === currentBgIdx;
          const isNeighbor = idx === (currentBgIdx + bgImages.length - 1) % bgImages.length;
          if (!isActive && !isNeighbor && idx !== 0) return null;
          return (
          <motion.img
            key={`bgblur-${src}`}
            src={src}
            alt=""
            initial={{ opacity: idx === 0 ? 1 : 0 }}
            animate={{ opacity: isActive ? 1 : 0 }}
            transition={{ duration: 1.5, ease: "easeInOut" }}
            className="absolute inset-0 w-full h-full object-cover"
            style={{ filter: 'blur(48px) saturate(1.5)' }}
            loading={idx === 0 ? 'eager' : 'lazy'}
            decoding="async"
          />
          );
        })}
      </div>

      {/* Layer 1 — Main sharp image (scale-110, animated), top edge feathered to blur layer */}
      <motion.div className="absolute inset-0 z-[1] select-none pointer-events-none"
        style={parallax ? {
          y: y1, opacity, filter: `blur(${blur}px)`,
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 7%, black 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 7%, black 100%)',
        } : {
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 7%, black 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 7%, black 100%)',
        }}>
        {bgImages.map((src, idx) => {
          const isActive = idx === currentBgIdx;
          const isNeighbor = idx === (currentBgIdx + bgImages.length - 1) % bgImages.length;
          if (!isActive && !isNeighbor && idx !== 0) return null;
          return (
          <motion.img
            key={src}
            src={src}
            alt=""
            initial={{ opacity: idx === 0 ? 1 : 0 }}
            animate={{ opacity: isActive ? 1 : 0 }}
            transition={{ duration: 1.5, ease: "easeInOut" }}
            className="absolute inset-0 w-full h-full object-cover scale-110"
            loading={idx === 0 ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={idx === 0 ? 'high' : 'low'}
          />
          );
        })}
      </motion.div>

      {/* Fixed dark overlay — rich iris-toned gradient, never shifts */}
      <div className="absolute inset-0 z-[2] pointer-events-none"
        style={{ background: 'linear-gradient(to bottom, #1a1511 0%, rgba(54,39,29,0.35) 25%, rgba(54,39,29,0.6) 55%, rgba(26,21,17,0.85) 100%)' }}
      />

      <motion.div
        style={parallax ? { opacity: contentOpacity, scale } : undefined}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className="relative z-10 text-center flex flex-col items-center max-w-6xl px-5 pointer-events-none"
      >
        <motion.div style={parallax ? { y: titleY } : undefined} className="mb-0 flex flex-col items-center">
          <motion.h1
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, duration: 1 }}
            className={`${mode === 'compact' ? 'text-[2.15rem]' : 'text-[5.2rem]'} md:text-[20rem] font-calligraphy-thin text-white leading-none mb-0 drop-shadow-2xl flex items-center`}
          >
            云上<span
              className="inline-block font-calligraphy-thin cursor-default transition-all duration-300 transform"
              style={{
                backgroundImage: `linear-gradient(90deg, ${mixedColors.join(', ')}, ${mixedColors[0]})`,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
                backgroundSize: '400% 100%',
                backgroundPosition: `${(mousePos.y * 0.3) + 35}% 0%`,
                filter: `drop-shadow(0 0 60px ${mixedColors[2]}44) contrast(1.15) saturate(1.1)`
              }}
            >虹</span>
          </motion.h1>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8, duration: 1 }}
            className={`flex gap-[0.1em] ${mode === 'compact' ? 'text-lg mt-[-0.35rem]' : 'text-[2.6rem] mt-[-1.6rem]'} md:text-[8rem] font-display tracking-tight md:mt-[-6rem] drop-shadow-lg`}
          >
            <span className="text-iris-brand">I</span>
            <span className="text-iris-brand-blue">r</span>
            <span className="text-iris-primary">i</span>
            <span className="text-iris-sage">s</span>
            <span className="text-iris-gold">V</span>
            <span className="text-iris-terra">i</span>
            <span className="text-iris-secondary">s</span>
            <span className="text-iris-accent">t</span>
            <span className="text-iris-dark-teal">a</span>
          </motion.div>
        </motion.div>

        <motion.div
          style={parallax ? { y: lineY, width: lineWidth } : undefined}
          initial={{ width: 0 }}
          animate={{ width: mode === 'compact' ? 120 : mode === 'cover' ? 180 : 600 }}
          transition={{ delay: 1, duration: 1 }}
          className={`h-[1px] bg-white/20 ${mode === 'compact' ? 'my-3' : 'my-6 md:my-10'}`}
        />

        <motion.p
          style={parallax ? { y: subtitleY } : undefined}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.2, duration: 1 }}
          className={`text-white/70 font-light font-serif italic uppercase ${
            mode === 'compact'
              ? 'hidden'
              : 'text-sm md:text-2xl mb-8 md:mb-16 tracking-[0.25em] md:tracking-[0.8em] max-w-xs md:max-w-4xl whitespace-normal md:whitespace-nowrap'
          }`}
        >
          — 民族服饰色彩数字人文平台 —
        </motion.p>

        {mode !== 'compact' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2, duration: 1 }}
          className="mt-4 md:mt-8"
        >
          <motion.div
            animate={{ y: [0, 12, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          >
            <ChevronDown size={32} className="text-iris-gold/60" strokeWidth={1} />
          </motion.div>
          {mode === 'cover' && (
            <p className="mt-3 text-[11px] tracking-[0.35em] text-white/55 uppercase pointer-events-auto">点击进入</p>
          )}
        </motion.div>
        )}
      </motion.div>

      <div className={`absolute left-0 w-full flex justify-between items-end z-20 pointer-events-none ${
        mode === 'compact' ? 'bottom-3 px-5' : 'bottom-10 md:bottom-12 px-5 md:px-12'
      }`}>
        <motion.div
          style={parallax ? { y: statsY, opacity: contentOpacity } : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.8 }}
          className={`flex text-white ${mode === 'compact' ? 'gap-6' : 'gap-8 md:gap-16'}`}
        >
          <Stat value={stats.photos} label="PHOTO ARCHIVE" />
          <Stat value={stats.palettes} label="COLOR PALETTES" />
          <Stat value={stats.regions} label="REGIONS" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2 }}
          className="hidden md:block"
        >
          <p className="text-[10px] tracking-[0.5em] text-white/30 uppercase font-bold text-right leading-relaxed">
            DIGITAL CONSERVATION AND CREATIVE <br /> DISSEMINATION OF ETHNIC COLORS
          </p>
        </motion.div>
      </div>
    </motion.section>
  );
};

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div className="flex flex-col items-center">
    <span className="text-xl md:text-4xl font-serif text-iris-gold font-bold leading-tight">
      <Counter value={value} />
    </span>
    <span className="text-[8px] md:text-xs tracking-widest text-white/60 font-bold uppercase mt-1">
      {label}
    </span>
  </div>
);
