import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import wordsData from './crossword-splash-words.json';

const GRID_SRC = '/crossword-splash/grid.png';
const STORAGE_KEY = 'irisvista-crossword-splash';

type Fragment = { x: number; y: number; w: number; h: number };
type Word = {
  text: string;
  fragments: Fragment[];
  cx: number;
  cy: number;
};

const { width: GRID_W, height: GRID_H, words } = wordsData as {
  width: number;
  height: number;
  words: Word[];
};

function hash(i: number) {
  const n = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function scatterOf(word: Word, index: number) {
  const midX = GRID_W / 2;
  const midY = GRID_H / 2;
  let dx = word.cx - midX;
  let dy = word.cy - midY;
  const len = Math.hypot(dx, dy);
  if (len < 8) {
    const a = hash(index) * Math.PI * 2;
    dx = Math.cos(a);
    dy = Math.sin(a);
  } else {
    dx /= len;
    dy /= len;
  }
  const dist = 280 + hash(index + 3) * 640;
  const delay = Math.min(0.42, (len / Math.hypot(midX, midY)) * 0.38);
  return {
    x: dx * dist,
    y: dy * dist,
    rotate: (hash(index + 9) - 0.5) * 56,
    delay,
  };
}

function shouldSplash() {
  if (typeof window === 'undefined') return false;
  if (window.location.pathname !== '/') return false;
  if (sessionStorage.getItem(STORAGE_KEY)) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

export function CrosswordSplash() {
  const location = useLocation();
  const [phase, setPhase] = useState<'boot' | 'hold' | 'fly' | 'gone'>(() =>
    shouldSplash() ? 'boot' : 'gone',
  );
  const [scale, setScale] = useState(0.38);

  useEffect(() => {
    const fit = () => {
      setScale(
        Math.min((window.innerWidth * 0.92) / GRID_W, (window.innerHeight * 0.88) / GRID_H),
      );
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    if (location.pathname !== '/') {
      setPhase('gone');
      return;
    }
    if (sessionStorage.getItem(STORAGE_KEY)) {
      setPhase('gone');
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      sessionStorage.setItem(STORAGE_KEY, '1');
      setPhase('gone');
      return;
    }

    let holdTimer = 0;
    let flyTimer = 0;
    const img = new Image();
    img.src = GRID_SRC;
    img.onload = () => {
      setPhase('hold');
      document.body.style.overflow = 'hidden';
      holdTimer = window.setTimeout(() => setPhase('fly'), 720);
      flyTimer = window.setTimeout(() => {
        sessionStorage.setItem(STORAGE_KEY, '1');
        setPhase('gone');
        document.body.style.overflow = '';
      }, 720 + 1680);
    };
    img.onerror = () => setPhase('gone');

    return () => {
      window.clearTimeout(holdTimer);
      window.clearTimeout(flyTimer);
      document.body.style.overflow = '';
    };
  }, [location.pathname]);

  const motions = useMemo(() => words.map((word, i) => scatterOf(word, i)), []);

  const skip = () => {
    sessionStorage.setItem(STORAGE_KEY, '1');
    document.body.style.overflow = '';
    setPhase('gone');
  };

  const flying = phase === 'fly';

  return (
    <AnimatePresence>
      {phase !== 'gone' && (
        <motion.div
          className="fixed inset-0 z-[400] flex items-center justify-center bg-white cursor-pointer"
          onClick={skip}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          role="presentation"
          aria-hidden
        >
          <div
            className="relative shrink-0 origin-center"
            style={{
              width: GRID_W,
              height: GRID_H,
              transform: `scale(${scale})`,
            }}
          >
            {words.map((word, i) => {
              const m = motions[i];
              return word.fragments.map((frag, j) => (
                <motion.div
                  key={`${i}-${j}`}
                  className="absolute"
                  style={{
                    left: frag.x,
                    top: frag.y,
                    width: frag.w,
                    height: frag.h,
                    backgroundImage: `url(${GRID_SRC})`,
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: `-${frag.x}px -${frag.y}px`,
                    backgroundSize: `${GRID_W}px ${GRID_H}px`,
                    willChange: 'transform, opacity',
                  }}
                  initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                  animate={
                    flying
                      ? { x: m.x, y: m.y, rotate: m.rotate, opacity: 0 }
                      : { x: 0, y: 0, rotate: 0, opacity: 1 }
                  }
                  transition={{
                    duration: 1.28,
                    delay: m.delay,
                    ease: [0.18, 0.7, 0.22, 1],
                  }}
                />
              ));
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
