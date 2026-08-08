import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { SectionTitle } from '@/src/components/SectionTitle';
import { useColorMode } from '@/src/contexts/ColorModeContext';
import { hexToRgbArray } from '@/src/utils/colorUtils';
import { ArrowLeft } from 'lucide-react';

interface ColorItem {
  color_id: number;
  color_name: string;
  hex_code: string;
  native_name_tib?: string | null;
  native_name_yi?: string | null;
  native_name_kor?: string | null;
  node_ethnic_id?: number | null;
  description?: string | null;
}

function luminance(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

const ETHNIC_MAP: Record<number, string> = { 1: '藏族', 2: '彝族', 3: '朝鲜族' };

export const PaletteLibraryPage = () => {
  const [colors, setColors] = useState<ColorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'tibetan' | 'yi' | 'korean'>('all');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const { fmt } = useColorMode();

  useEffect(() => {
    supabase
      .from('kg_colors')
      .select('color_id, color_name, hex_code, native_name_tib, native_name_yi, native_name_kor, node_ethnic_id')
      .order('node_ethnic_id')
      .order('color_id')
      .then(({ data }) => {
        if (data && data.length > 0) {
          setColors(data as ColorItem[]);
        }
        setLoading(false);
      });
  }, []);

  const ethnicFilterId = filter === 'tibetan' ? 1 : filter === 'yi' ? 2 : filter === 'korean' ? 3 : null;
  const filtered = filter === 'all' ? colors : colors.filter(c => c.node_ethnic_id === ethnicFilterId);

  const copyColor = (hex: string, id: number) => {
    const [r, g, b] = hexToRgbArray(hex);
    navigator.clipboard.writeText(fmt(r, g, b));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1200);
  };

  return (
    <div className="min-h-screen bg-[#0f1117] pt-24 pb-16 px-6 md:px-12">
      <div className="max-w-6xl mx-auto">
        <Link to="/?scrollTo=quick-entry" className="inline-flex items-center gap-2 text-white/40 hover:text-white/70 text-sm mb-6 transition-colors">
          <ArrowLeft size={16} /> 返回首页
        </Link>

        <SectionTitle title="COLOR LIBRARY" subtitle="色彩库" className="border-white/10" />

        {/* Filter */}
        <div className="flex gap-2 mb-8">
          {[
            { key: 'all' as const, label: '全部', color: '#888' },
            { key: 'tibetan' as const, label: '藏族', color: '#1a4f8a' },
            { key: 'yi' as const, label: '彝族', color: '#b03020' },
            { key: 'korean' as const, label: '朝鲜族', color: '#2a6040' },
          ].map(btn => (
            <button
              key={btn.key}
              onClick={() => setFilter(btn.key)}
              className={`px-4 py-2 text-xs font-semibold rounded transition-all border ${
                filter === btn.key
                  ? 'bg-white/10 border-white/20 text-white'
                  : 'border-white/10 text-gray-500 hover:text-gray-300 hover:border-white/15'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-gray-500 text-sm">加载中...</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map(color => {
              const isLight = luminance(color.hex_code) > 0.45;
              const ethnicLabel = ETHNIC_MAP[color.node_ethnic_id ?? 0] || '';
              const nativeNames = [
                color.native_name_tib && `藏 ${color.native_name_tib}`,
                color.native_name_yi && `彝 ${color.native_name_yi}`,
                color.native_name_kor && `朝 ${color.native_name_kor}`,
              ].filter(Boolean);

              return (
                <div
                  key={color.color_id}
                  className="rounded-xl overflow-hidden border border-white/8 transition-all hover:border-white/15 hover:shadow-lg hover:shadow-black/30"
                >
                  {/* Color block */}
                  <div
                    className="h-36 relative cursor-pointer flex items-end p-4"
                    style={{ background: color.hex_code }}
                    onClick={() => copyColor(color.hex_code, color.color_id)}
                  >
                    {copiedId === color.color_id && (
                      <div className={`absolute inset-0 flex items-center justify-center text-sm font-semibold ${isLight ? 'text-black/60' : 'text-white/60'}`}>
                        已复制
                      </div>
                    )}
                    <div className="flex items-end justify-between w-full">
                      <span className={`text-sm font-mono ${isLight ? 'text-black/50' : 'text-white/50'}`}>
                        {(() => { const [r,g,b] = hexToRgbArray(color.hex_code); return fmt(r,g,b); })()}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded ${isLight ? 'bg-black/10 text-black/60' : 'bg-white/10 text-white/60'}`}>
                        {ethnicLabel}
                      </span>
                    </div>
                  </div>
                  {/* Info */}
                  <div className="p-4 bg-[#16181f]">
                    <h3 className="text-white font-semibold text-base">{color.color_name}</h3>
                    {nativeNames.length > 0 && (
                      <div className="text-gray-500 text-xs mt-1.5 space-y-0.5">
                        {nativeNames.map((name, i) => (
                          <p key={i}>{name}</p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
