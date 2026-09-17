import React, { useState, useEffect, useMemo } from 'react';
import { X, ChevronRight } from 'lucide-react';
import { useIsMobile } from '@/src/lib/useIsMobile';
import { rgbToHex } from '@/src/utils/colorUtils';
import type { StripeEntry } from '@/src/types';

interface DeckItem {
  id: string;
  image: string;
  title: string;
  author: string;
  views: number;
  stripes?: StripeEntry[];
}

interface CardDeckProps {
  items: DeckItem[];
  onItemClick: (id: string) => void;
  onViewMore: () => void;
}

const CAPSULE_COLORS = [
  { bg: 'rgba(255,183,178,0.35)', text: '#c45c52' },
  { bg: 'rgba(255,223,186,0.35)', text: '#b8832a' },
  { bg: 'rgba(255,255,186,0.35)', text: '#9a8f1a' },
  { bg: 'rgba(186,255,201,0.35)', text: '#2d8a4a' },
  { bg: 'rgba(186,225,255,0.35)', text: '#2a6fa8' },
  { bg: 'rgba(216,186,255,0.35)', text: '#6b3fa8' },
  { bg: 'rgba(255,186,223,0.35)', text: '#a83d6e' },
  { bg: 'rgba(186,255,255,0.35)', text: '#1a8a8a' },
];

function getCapsuleColor(index: number) {
  return CAPSULE_COLORS[index % CAPSULE_COLORS.length];
}

const THEME_HEX = [
  '#408C91', '#C5B789', '#2E5575', '#8A987F', '#7B6637',
  '#A9803D', '#3B615A', '#AD4C4E', '#5B4A9C', '#8C4356',
];

function hashN(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
  return Math.abs(h);
}

function deriveHexes(seed: string, n = 3): string[] {
  const h = hashN(seed);
  return Array.from({ length: n }, (_, i) => THEME_HEX[(h + i * 3) % THEME_HEX.length]);
}

function sampleImageColors(src: string, timeout = 2200): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (colors: string[]) => {
      if (settled) return;
      settled = true;
      resolve(colors);
    };
    const timer = window.setTimeout(() => finish([]), timeout);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish([]);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 140) continue;
          const r = data[i] >> 4 << 4;
          const g = data[i + 1] >> 4 << 4;
          const b = data[i + 2] >> 4 << 4;
          const key = `${r},${g},${b}`;
          const cur = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
          cur.n += 1;
          cur.r += data[i];
          cur.g += data[i + 1];
          cur.b += data[i + 2];
          buckets.set(key, cur);
        }
        finish(
          [...buckets.values()]
            .sort((a, b) => b.n - a.n)
            .slice(0, 4)
            .map((t) => rgbToHex(t.r / t.n, t.g / t.n, t.b / t.n))
        );
      } catch {
        finish([]);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish([]);
    };
    img.crossOrigin = 'anonymous';
    img.src = src;
  });
}

const GLAZE: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.4), inset 0 -2px 3px rgba(0,0,0,0.18)',
};

type BentoTile =
  | { kind: 'photo'; key: string; item: DeckItem; col: number; row: number }
  | { kind: 'color'; key: string; hex: string; col: number; row: number };

function buildBentoTiles(items: DeckItem[], sampled: Record<string, string[]>): BentoTile[] {
  const photoSpans: Array<[number, number]> = [[4, 3], [3, 2], [2, 2], [3, 3], [2, 3], [4, 2]];
  const colorSpans: Array<[number, number]> = [[2, 2], [1, 2], [2, 1], [1, 1], [2, 2], [3, 1]];
  const tiles: BentoTile[] = [];
  items.forEach((item, i) => {
    const [pc, pr] = photoSpans[i % photoSpans.length];
    tiles.push({ kind: 'photo', key: `p-${item.id}`, item, col: pc, row: pr });

    const fromStripes = (item.stripes || [])
      .filter((s) => Number.isFinite(s.r))
      .sort((a, b) => (b.ratio || 0) - (a.ratio || 0))
      .map((s) => rgbToHex(s.r, s.g, s.b));
    const colors = (fromStripes.length ? fromStripes : sampled[item.id] || deriveHexes(item.id + item.title));
    const n = Math.min(colors.length, 1 + (i % 2));
    for (let j = 0; j < n; j++) {
      const [cc, cr] = colorSpans[(i + j) % colorSpans.length];
      tiles.push({ kind: 'color', key: `c-${item.id}-${j}`, hex: colors[j], col: cc, row: cr });
    }
  });
  return tiles;
}

export const CardDeck: React.FC<CardDeckProps> = ({ items, onItemClick, onViewMore }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedItem, setSelectedItem] = useState<DeckItem | null>(null);
  const isMobile = useIsMobile();

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedItem(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const displayCount = Math.min(items.length, 15);
  const [sampled, setSampled] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!isMobile) return;
    let live = true;
    const slice = items.slice(0, displayCount);
    Promise.all(
      slice.map(async (item) => {
        if (item.stripes && item.stripes.length > 0) return [item.id, [] as string[]] as const;
        const colors = await sampleImageColors(item.image);
        return [item.id, colors] as const;
      })
    ).then((entries) => {
      if (!live) return;
      const next: Record<string, string[]> = {};
      for (const [id, colors] of entries) {
        if (colors.length) next[id] = colors;
      }
      setSampled(next);
    });
    return () => {
      live = false;
    };
  }, [isMobile, items, displayCount]);

  const bentoTiles = useMemo(
    () => buildBentoTiles(items.slice(0, displayCount), sampled),
    [items, displayCount, sampled]
  );
  const cardW = 200;
  const step = 52; // overlap step — fixed layout, visual offset only on hover
  const totalW = cardW + displayCount * step;

  // Arc: center flat, edges fan out
  const getArc = (idx: number, total: number) => {
    const c = (total - 1) / 2;
    return (idx - c) * 2.2;
  };

  return (
    <div className="w-full">
      {isMobile ? (
        <div className="grid grid-cols-6 gap-[3px]" style={{ gridAutoRows: '48px' }}>
          {bentoTiles.map((tile) => {
            if (tile.kind === 'photo') {
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => setSelectedItem(tile.item)}
                  className="relative overflow-hidden rounded-[3px] bg-stone-200 p-0"
                  style={{ gridColumn: `span ${tile.col}`, gridRow: `span ${tile.row}`, ...GLAZE }}
                >
                  <img
                    src={tile.item.image}
                    alt={tile.item.title}
                    className="absolute inset-0 w-full h-full object-cover"
                    draggable={false}
                  />
                  <span className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/18 via-transparent to-black/25" />
                </button>
              );
            }
            return (
              <div
                key={tile.key}
                className="relative overflow-hidden rounded-[3px]"
                style={{
                  gridColumn: `span ${tile.col}`,
                  gridRow: `span ${tile.row}`,
                  backgroundColor: tile.hex,
                  ...GLAZE,
                }}
                aria-hidden
              >
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/35 via-transparent to-black/20" />
              </div>
            );
          })}
          {items.length > 0 && (
            <button
              type="button"
              onClick={onViewMore}
              className="relative overflow-hidden rounded-[3px] bg-[#F5F2EB] flex flex-col items-center justify-center gap-0.5 text-iris-dark-brown/50"
              style={{ gridColumn: 'span 2', gridRow: 'span 2', ...GLAZE }}
            >
              <ChevronRight size={16} />
              <span className="text-[9px] font-medium tracking-wide">More</span>
              <span className="text-[9px]">{items.length}</span>
            </button>
          )}
        </div>
      ) : (
      <div className="flex justify-center overflow-hidden" style={{ minHeight: '420px' }}>
        <div
          className="relative flex items-end"
          style={{ width: `${totalW}px`, height: '380px' }}
        >
          {items.slice(0, displayCount).map((item, idx) => {
            const isHov = hoveredIdx === idx;
            const isOther = hoveredIdx !== null && hoveredIdx !== idx;
            const baseLeft = idx * step;
            const arc = getArc(idx, displayCount + 1);

            return (
              <div
                key={item.id}
                className="absolute bottom-0 cursor-pointer"
                // FIXED position — never moves on hover. Only the inner card transforms visually.
                style={{
                  left: `${baseLeft}px`,
                  width: `${cardW}px`,
                  zIndex: isHov ? 50 : displayCount - idx + 2,
                  // Static hit-area: no transform here!
                }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setSelectedItem(item)}
              >
                {/* Inner card — this is what visually moves */}
                <div
                  style={{
                    transform: isHov
                      ? `translateY(-55px) scale(1.06) rotate(${arc - 1.5}deg)`
                      : isOther
                      ? `translateX(6px) rotate(${arc}deg)`
                      : `rotate(${arc}deg)`,
                    transformOrigin: 'bottom center',
                    transition: 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
                  }}
                >
                  <div
                    className="rounded-xl overflow-hidden shadow-lg border-2 border-white/80"
                    style={{
                      boxShadow: isHov
                        ? '0 20px 40px rgba(0,0,0,0.25), 0 0 0 1px rgba(200,169,110,0.25)'
                        : '0 4px 12px rgba(0,0,0,0.12)',
                      transition: 'box-shadow 0.35s ease',
                    }}
                  >
                    <div className="aspect-[3/4] relative overflow-hidden bg-gray-100">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        draggable={false}
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex flex-col justify-end p-3.5"
                        style={{
                          opacity: isHov ? 1 : 0,
                          transition: 'opacity 0.25s ease',
                        }}
                      >
                        <p className="text-white text-sm font-medium truncate mb-1.5">{item.title}</p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium backdrop-blur-sm"
                            style={{
                              backgroundColor: getCapsuleColor(idx).bg,
                              color: getCapsuleColor(idx).text,
                            }}
                          >
                            {item.author}
                          </span>
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium backdrop-blur-sm"
                            style={{
                              backgroundColor: getCapsuleColor(idx + 3).bg,
                              color: getCapsuleColor(idx + 3).text,
                            }}
                          >
                            {item.views.toLocaleString()} views
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* View More card */}
          {items.length > 0 && (
            <div
              className="absolute bottom-0 cursor-pointer"
              style={{
                left: `${displayCount * step}px`,
                width: `${cardW}px`,
                zIndex: hoveredIdx === displayCount ? 50 : 1,
              }}
              onMouseEnter={() => setHoveredIdx(displayCount)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={onViewMore}
            >
              <div
                style={{
                  transform: hoveredIdx === displayCount
                    ? `translateY(-55px) scale(1.06) rotate(${getArc(displayCount, displayCount + 1) - 1.5}deg)`
                    : hoveredIdx !== null && hoveredIdx !== displayCount
                    ? `translateX(6px) rotate(${getArc(displayCount, displayCount + 1)}deg)`
                    : `rotate(${getArc(displayCount, displayCount + 1)}deg)`,
                  transformOrigin: 'bottom center',
                  transition: 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
              >
                <div
                  className="rounded-xl overflow-hidden shadow-lg border-2 border-white/80 bg-white flex items-center justify-center"
                  style={{
                    height: `${cardW * 4 / 3}px`,
                    boxShadow: hoveredIdx === displayCount
                      ? '0 20px 40px rgba(0,0,0,0.25)'
                      : '0 4px 12px rgba(0,0,0,0.12)',
                    transition: 'box-shadow 0.35s ease',
                  }}
                >
                  <div className="flex flex-col items-center gap-2.5 text-iris-dark-brown/50">
                    <div className="w-10 h-10 rounded-full border-2 border-iris-dark-brown/30 flex items-center justify-center">
                      <ChevronRight size={20} />
                    </div>
                    <span className="text-xs font-medium tracking-wide">View More</span>
                    <span className="text-[10px] text-iris-dark-brown/40">{items.length} 张</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Detail modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          onClick={() => setSelectedItem(null)}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div
            className="relative bg-white rounded-2xl overflow-hidden shadow-2xl max-w-lg w-full"
            style={{ animation: 'zoomIn 0.2s ease' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedItem(null)}
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 transition-colors"
            >
              <X size={14} />
            </button>
            <div className="aspect-[4/5] relative">
              <img src={selectedItem.image} alt={selectedItem.title} className="w-full h-full object-cover" />
            </div>
            <div className="p-5">
              <h3 className="text-lg font-serif font-bold text-iris-dark-brown">{selectedItem.title}</h3>
              <div className="flex items-center gap-2 mt-3 flex-wrap">
                <span
                  className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium"
                  style={{ backgroundColor: getCapsuleColor(0).bg, color: getCapsuleColor(0).text }}
                >
                  {selectedItem.author}
                </span>
                <span
                  className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium"
                  style={{ backgroundColor: getCapsuleColor(3).bg, color: getCapsuleColor(3).text }}
                >
                  {selectedItem.views.toLocaleString()} views
                </span>
              </div>
              <button
                onClick={() => { setSelectedItem(null); onItemClick(selectedItem.id); }}
                className="mt-5 w-full py-2.5 bg-iris-primary text-white text-sm font-medium rounded-lg hover:bg-iris-primary/90 transition-colors"
              >
                查看详情
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
