import React, { useEffect, useState } from 'react';
import { SectionTitle } from '@/src/components/SectionTitle';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/src/lib/supabase';

interface RegionData {
  region_id: number;
  region_name: string;
  parent_region_id?: number;
  description?: string;
  image_count: number;
  // SVG position (predefined for visual layout)
  x: number;
  y: number;
  alt: number;
}

const REGION_POSITIONS: Record<string, { x: number; y: number; alt: number }> = {
  '拉萨市': { x: 15, y: 150, alt: 3650 },
  '林芝市': { x: 25, y: 200, alt: 3100 },
  '日喀则市': { x: 12, y: 230, alt: 3850 },
  '香格里拉市': { x: 35, y: 185, alt: 3280 },
  '丽江市': { x: 42, y: 260, alt: 2400 },
  '大理白族自治州': { x: 48, y: 290, alt: 2050 },
  '昆明市': { x: 50, y: 320, alt: 1890 },
  '凉山彝族自治州': { x: 60, y: 350, alt: 2200 },
  '成都市': { x: 70, y: 450, alt: 500 },
  '阿坝藏族羌族自治州': { x: 55, y: 390, alt: 3300 },
  '贵阳市': { x: 80, y: 380, alt: 1100 },
  '西宁市': { x: 35, y: 120, alt: 2260 },
  '兰州市': { x: 55, y: 180, alt: 1520 },
  '重庆市': { x: 75, y: 340, alt: 250 },
};

const DEFAULT_REGIONS: RegionData[] = [
  { region_id: 7, region_name: '拉萨', parent_region_id: 1, description: '雪域高原的色彩圣殿，万千经幡汇聚的信仰红。', image_count: 0, x: 15, y: 150, alt: 3650 },
  { region_id: 72, region_name: '林芝', parent_region_id: 1, description: '西藏江南，桃花与雪峰共存的色彩秘境。', image_count: 0, x: 25, y: 200, alt: 3100 },
  { region_id: 73, region_name: '日喀则', parent_region_id: 1, description: '后藏文化中心，唐卡与氆氇的千年传承。', image_count: 0, x: 12, y: 230, alt: 3850 },
  { region_id: 57, region_name: '香格里拉', parent_region_id: 50, description: '消失的地平线，横断山脉间的五彩祥云。', image_count: 0, x: 35, y: 185, alt: 3280 },
  { region_id: 74, region_name: '丽江', parent_region_id: 3, description: '纳西东巴文化的彩色密码，蓝月谷的靛蓝倒影。', image_count: 0, x: 42, y: 260, alt: 2400 },
  { region_id: 75, region_name: '大理', parent_region_id: 3, description: '苍山洱海间，扎染与蜡染的千年对话。', image_count: 0, x: 48, y: 290, alt: 2050 },
  { region_id: 47, region_name: '昆明', parent_region_id: 3, description: '红土高原的明珠，两千年滇南服饰色彩的温床。', image_count: 0, x: 50, y: 320, alt: 1890 },
  { region_id: 76, region_name: '凉山', parent_region_id: 2, description: '彝族三色体系的故乡，百褶裙与查尔瓦的摇篮。', image_count: 0, x: 60, y: 350, alt: 2200 },
  { region_id: 77, region_name: '阿坝', parent_region_id: 2, description: '藏羌走廊，碉楼与经幡交织的高原色彩。', image_count: 0, x: 55, y: 390, alt: 3300 },
  { region_id: 26, region_name: '成都', parent_region_id: 2, description: '天府之国，锦绣文化的源头，沃野千里的斑斓。', image_count: 0, x: 70, y: 450, alt: 500 },
  { region_id: 60, region_name: '贵阳', parent_region_id: 4, description: '黔中秘境，苗绣与靛蓝染色的灵魂交响。', image_count: 0, x: 80, y: 380, alt: 1100 },
  { region_id: 78, region_name: '西宁', parent_region_id: 5, description: '河湟谷地，汉藏交融的丝路色彩驿站。', image_count: 0, x: 35, y: 120, alt: 2260 },
  { region_id: 79, region_name: '兰州', parent_region_id: 5, description: '黄河之滨，丝路古道上的染织技艺重镇。', image_count: 0, x: 55, y: 180, alt: 1520 },
  { region_id: 80, region_name: '重庆', parent_region_id: 2, description: '两江交汇，巴渝文化的锦绣与码头烟火。', image_count: 0, x: 75, y: 340, alt: 250 },
];

const REGION_LABELS: Record<string, string> = {
  '拉萨': 'LHASA',
  '林芝': 'NYINGCHI',
  '日喀则': 'SHIGATSE',
  '香格里拉': 'SHANGRI-LA',
  '丽江': 'LIJIANG',
  '大理': 'DALI',
  '昆明': 'KUNMING',
  '凉山': 'LIANGSHAN',
  '阿坝': 'ABA',
  '成都': 'CHENGDU',
  '贵阳': 'GUIYANG',
  '西宁': 'XINING',
  '兰州': 'LANZHOU',
  '重庆': 'CHONGQING',
};

export const MapSection = () => {
  const [regions, setRegions] = useState<RegionData[]>(DEFAULT_REGIONS);
  const [selectedRegion, setSelectedRegion] = useState<RegionData>(DEFAULT_REGIONS[0]);
  const [cityCounts, setCityCounts] = useState<{ name: string; count: number }[]>([]);

  useEffect(() => {
    async function fetchRegions() {
      const [{ data: allRegions }, { data: images }] = await Promise.all([
        supabase.from('regions').select('region_id, region_name, parent_region_id'),
        supabase.from('images').select('region_id'),
      ]);

      const byId = new Map(
        (allRegions || []).map((r: any) => [r.region_id as number, r as {
          region_id: number;
          region_name: string;
          parent_region_id?: number;
        }])
      );
      const ridgeKeys = Object.keys(REGION_POSITIONS);
      const ridgeCounts = new Map<string, number>();
      const extra = new Map<string, number>();

      const aliasesOf = (key: string) => {
        const short = key
          .replace(/市$/, '')
          .replace('白族自治州', '')
          .replace('彝族自治州', '')
          .replace('藏族羌族自治州', '');
        return [key, short, `${short}市`];
      };

      for (const img of images || []) {
        if (!(img as any).region_id) continue;
        let current = byId.get((img as any).region_id);
        const seen = new Set<number>();
        let placed = false;
        while (current && !seen.has(current.region_id)) {
          seen.add(current.region_id);
          const hit = ridgeKeys.find((key) =>
            aliasesOf(key).some((alias) =>
              current.region_name === alias || current.region_name.includes(alias)
            )
          );
          if (hit) {
            ridgeCounts.set(hit, (ridgeCounts.get(hit) || 0) + 1);
            placed = true;
            break;
          }
          current = current.parent_region_id ? byId.get(current.parent_region_id) : undefined;
        }
        if (!placed) {
          const leaf = byId.get((img as any).region_id);
          if (leaf) extra.set(leaf.region_name, (extra.get(leaf.region_name) || 0) + 1);
        }
      }

      const next = DEFAULT_REGIONS.map((region) => {
        const key = ridgeKeys.find((k) =>
          k.includes(region.region_name) || region.region_name.includes(k.replace(/市$/, ''))
        );
        return { ...region, image_count: (key ? ridgeCounts.get(key) : 0) || 0 };
      });

      setRegions(next);
      setSelectedRegion(next[0]);
      setCityCounts(
        [...extra.entries()]
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 24)
      );
    }

    fetchRegions();
  }, []);

  const sortedRegions = [...regions].sort((a, b) => a.x - b.x);
  const ridgePath = sortedRegions.reduce((acc, r, i, arr) => {
    const x = r.x * 10;
    const y = r.y;
    if (i === 0) return `M ${x} ${y}`;
    const prev = arr[i - 1];
    const prevX = prev.x * 10;
    const prevY = prev.y;
    const cp1x = prevX + (x - prevX) / 2;
    const cp1y = prevY;
    const cp2x = prevX + (x - prevX) / 2;
    const cp2y = y;
    return `${acc} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${x} ${y}`;
  }, '');

  return (
    <section id="map" className="py-12 md:py-24 px-4 md:px-12 bg-iris-secondary/10 overflow-hidden scroll-mt-16">
      <SectionTitle title="CULTURAL MAP" subtitle="高原山脊：文化中心分布" />

      <div className="straight-border bg-white p-4 md:p-20 flex flex-col items-center relative min-h-[420px] md:min-h-[600px]">
        <div className="w-full max-w-5xl h-[340px] md:h-[500px] relative overflow-x-auto">
          <svg viewBox="0 0 1000 500" className="absolute inset-0 w-full h-full overflow-visible">
            {[100, 200, 300, 400].map(y => (
              <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="currentColor" className="text-iris-dark-brown/5" strokeDasharray="2,4" />
            ))}

            <motion.path
              d={ridgePath}
              initial={{ pathLength: 0, opacity: 0 }}
              whileInView={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 2, ease: "easeInOut" }}
              fill="none"
              stroke="url(#ridgeGradient)"
              strokeWidth="1.5"
              strokeDasharray="4,6"
              className="drop-shadow-[0_0_10px_rgba(212,175,55,0.2)]"
            />

            <defs>
              <linearGradient id="ridgeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#AD4C4E" />
                <stop offset="25%" stopColor="#A9803D" />
                <stop offset="50%" stopColor="#408C91" />
                <stop offset="75%" stopColor="#5B4A9C" />
                <stop offset="100%" stopColor="#8DA2B5" />
              </linearGradient>
            </defs>

            {regions.map(region => (
              <line
                key={`line-${region.region_id}`}
                x1={region.x * 10} y1={region.y}
                x2={region.x * 10} y2="500"
                stroke="currentColor"
                className="text-iris-dark-brown/5"
              />
            ))}
          </svg>

          {regions.map((region) => (
            <div
              key={region.region_id}
              className="absolute group z-10 cursor-pointer -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${region.x}%`, top: region.y }}
              onMouseEnter={() => setSelectedRegion(region)}
              onClick={() => setSelectedRegion(region)}
            >
              <motion.div
                whileHover={{ scale: 1.5 }}
                className="relative flex flex-col items-center"
              >
                <div className="absolute -top-8 text-[9px] font-mono text-iris-primary opacity-0 group-hover:opacity-100 transition-opacity">
                  {region.alt}m
                </div>
                <div className="w-4 h-4 rounded-full bg-white border-2 border-iris-primary group-hover:bg-iris-primary group-hover:scale-125 transition-all shadow-lg" />
                <div className="absolute top-6 whitespace-nowrap text-center">
                  <span className="block text-[11px] font-bold tracking-tight text-iris-dark-brown group-hover:text-iris-primary transition-colors">
                    {region.region_name}
                  </span>
                  <span className="block text-[8px] tracking-widest text-iris-dark-brown/30 uppercase font-bold">
                    {REGION_LABELS[region.region_name] || ''}
                  </span>
                </div>
              </motion.div>
            </div>
          ))}

          <AnimatePresence mode="wait">
            {selectedRegion && (
              <motion.div
                key={selectedRegion.region_id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="absolute left-0 bottom-0 w-full md:w-80 bg-iris-dark-brown text-white p-6 md:p-10 straight-border shadow-2xl z-20"
              >
                <div className="mb-4">
                  <h4 className="text-2xl font-serif font-bold text-iris-gold">{selectedRegion.region_name}</h4>
                  <p className="text-[10px] tracking-[0.4em] opacity-40 uppercase font-bold">{REGION_LABELS[selectedRegion.region_name] || ''}</p>
                </div>
                <div className="flex gap-4 mb-6">
                  <div className="flex flex-col">
                    <span className="text-xs opacity-30 uppercase font-bold tracking-widest">Altitude</span>
                    <span className="text-lg font-mono">{selectedRegion.alt}<span className="text-[10px]">M</span></span>
                  </div>
                  <div className="w-[1px] h-full bg-white/10" />
                  <div className="flex flex-col">
                    <span className="text-xs opacity-30 uppercase font-bold tracking-widest">Images</span>
                    <span className="text-lg font-mono">{selectedRegion.image_count}</span>
                  </div>
                </div>
                {selectedRegion.description && (
                  <p className="text-sm font-serif italic opacity-70 leading-relaxed mb-8">
                    "{selectedRegion.description}"
                  </p>
                )}
                <button className="w-full py-4 border border-white/20 text-[10px] font-bold tracking-widest uppercase hover:bg-iris-gold hover:text-iris-dark-brown transition-all">
                  VIEW CULTURAL DATA
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="absolute right-0 top-0 text-right">
            <h5 className="text-[10px] font-bold tracking-[0.5em] text-iris-dark-brown/50 uppercase mb-2">Altitude Mapping</h5>
            <div className="flex flex-col gap-1 items-end">
              <div className="flex items-center gap-2">
                <span className="text-[9px] text-iris-dark-brown/30">4000m</span>
                <div className="w-12 h-[1px] bg-iris-dark-brown/10" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[9px] text-iris-dark-brown/30">0m</span>
                <div className="w-12 h-[1px] bg-iris-dark-brown/10" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {cityCounts.length > 0 && (
        <div className="mt-8 max-w-5xl mx-auto">
          <h5 className="text-[10px] font-bold tracking-[0.4em] text-iris-dark-brown/50 uppercase mb-3">
            未上山脊的市级计数
          </h5>
          <div className="flex flex-wrap gap-2">
            {cityCounts.map((city) => (
              <span key={city.name} className="text-xs px-2.5 py-1 bg-white border border-iris-dark-brown/10 text-iris-dark-brown/70">
                {city.name} · {city.count}
              </span>
            ))}
          </div>
        </div>
      )}

      {cityCounts.length > 0 && (
        <div className="mt-8 max-w-5xl mx-auto">
          <h5 className="text-[10px] font-bold tracking-[0.4em] text-iris-dark-brown/50 uppercase mb-3">
            未上山脊的市级计数
          </h5>
          <div className="flex flex-wrap gap-2">
            {cityCounts.map((city) => (
              <span key={city.name} className="text-xs px-2.5 py-1 bg-white border border-iris-dark-brown/10 text-iris-dark-brown/70">
                {city.name} · {city.count}
              </span>
            ))}
          </div>
        </div>
      )}

      <p className="mt-12 text-center text-[10px] text-iris-dark-brown/40 uppercase tracking-[0.6em] font-bold italic">
        ✧ Spatial distribution of cultural heritage centers across the topographic ridge ✧
      </p>
    </section>
  );
};
