import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { supabase } from '@/src/lib/supabase';
import { SectionTitle } from '@/src/components/SectionTitle';
import { StripeVis } from '@/src/components/StripeVis';
import { CropOverlay } from '@/src/components/CropOverlay';
import { GalleryModal } from '@/src/components/GalleryModal';
import { useIsMobile } from '@/src/lib/useIsMobile';
import type { StripeEntry } from '@/src/types';

const PAGE_SIZE = 16;
const HOME_LIMIT = 12;

interface PaletteItem {
  id: number;
  title: string;
  image: string;
  originalImage?: string;  // 原始摄影图（用于带裁切框的展示）
  crop?: { x: number; y: number; w: number; h: number };  // 裁切坐标百分比
  author: string;
  views: number;
  stripes: StripeEntry[];
}

const FALLBACK_ITEMS: PaletteItem[] = [
  {
    id: -1,
    title: '藏地原生系列 01',
    image: '/archive_01_detail.png',
    author: '5 STRIPES',
    views: 0,
    stripes: [
      { r: 64, g: 140, b: 145, ratio: 20, name: '藏青绿' },
      { r: 197, g: 183, b: 137, ratio: 30, name: '高原米黄' },
      { r: 173, g: 76, b: 78, ratio: 10, name: '藏红' },
      { r: 46, g: 85, b: 117, ratio: 20, name: '深藏蓝' },
      { r: 169, g: 128, b: 61, ratio: 20, name: '藏金' },
    ]
  },
  {
    id: -2,
    title: '藏地原生肖像 01',
    image: '/real_tibetan_detail.jpg',
    author: '7 STRIPES',
    views: 0,
    stripes: [
      { r: 39, g: 116, b: 88, ratio: 26, name: '藏域翠绿' },
      { r: 17, g: 24, b: 39, ratio: 5, name: '玄黑' },
      { r: 72, g: 168, b: 138, ratio: 18, name: '薄荷蓝绿' },
      { r: 17, g: 24, b: 39, ratio: 5, name: '玄黑' },
      { r: 232, g: 212, b: 184, ratio: 16, name: '暖米白' },
      { r: 17, g: 24, b: 39, ratio: 5, name: '玄黑' },
      { r: 39, g: 116, b: 88, ratio: 25, name: '藏域翠绿' },
    ]
  }
];

export const PaletteSection = () => {
  const [items, setItems] = useState<PaletteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [galleryOpen, setGalleryOpen] = useState(false);

  useEffect(() => {
    async function fetchPalettes() {
      // 查询有 stripes_data 的图片（JSONB 不为空）— 含 parent_id 以便追索摄影原图
      const { data: images, error } = await supabase
        .from('images')
        .select('image_id, image_url, thumbnail_url, title, view_count, stripes_data, crop_x, crop_y, crop_w, crop_h, parent_id')
        .not('stripes_data', 'is', null)
        .order('image_id', { ascending: false })
        .limit(PAGE_SIZE);

      if (error || !images || images.length === 0) {
        setItems([]);
        setLoading(false);
        return;
      }

      // 收集所有需要查询的父图 ID（去重）
      const parentIds = [...new Set(images.map((img: any) => img.parent_id).filter(Boolean))] as number[];
      const parentUrlMap = new Map<number, string>();
      const parentTitleMap = new Map<number, string>();

      if (parentIds.length > 0) {
        try {
          // 批量拉父图 image_url + title
          const { data: parents } = await supabase
            .from('images')
            .select('image_id, image_url, title')
            .in('image_id', parentIds);
          if (parents) {
            parents.forEach((p: any) => {
              parentUrlMap.set(p.image_id, p.image_url);
              parentTitleMap.set(p.image_id, p.title || 'Untitled');
            });
          }
        } catch {
          // parent fetch 失败不阻塞渲染 — 退化用子图自身 URL 和标题
        }
      }

      const result: PaletteItem[] = images.map((img: any) => {
        const hasCrop = img.crop_x != null && img.crop_y != null && img.crop_w != null && img.crop_h != null;
        // 若有 parent_id → 这是特写子图，用父图（摄影原图）作展示；裁切框基于父图定位
        const parentUrl = img.parent_id ? parentUrlMap.get(img.parent_id) : undefined;
        const showCrop = hasCrop && !!parentUrl;

        return {
          id: img.image_id,
          // 子图优先显示父图（关联摄影原图）的标题；无父图直接用自己的 title
          title: img.parent_id
            ? (parentTitleMap.get(img.parent_id) || img.title || 'Untitled')
            : (img.title || 'Untitled'),
          // 子图→父图URL；无父图的→自身URL或缩略图URL
          image: parentUrl || (hasCrop ? img.image_url : (img.thumbnail_url || img.image_url)),
          originalImage: showCrop ? parentUrl : undefined,
          crop: showCrop ? { x: Number(img.crop_x), y: Number(img.crop_y), w: Number(img.crop_w), h: Number(img.crop_h) } : undefined,
          author: `${(img.stripes_data || []).length} STRIPES`,
          views: img.view_count || 0,
          stripes: img.stripes_data || [],
        };
      });

      if (result.length > 0) setItems(result);
      setLoading(false);
    }

    fetchPalettes();
  }, []);

  if (loading) {
    return (
      <section id="palette" className="py-12 md:py-24 px-4 md:px-12 bg-[#F5F2EB] scroll-mt-16">
        <SectionTitle title="PALETTE" subtitle="色卡" />
        <div className="text-center text-gray-400 py-12">Loading...</div>
      </section>
    );
  }

  return (
    <section id="palette" className="py-12 md:py-24 px-4 md:px-12 bg-[#F5F2EB] scroll-mt-16">
      <SectionTitle
        title="PALETTE"
        subtitle="色卡"
        onClick={items.length > HOME_LIMIT ? () => setGalleryOpen(true) : undefined}
      />
      {items.length === 0 ? (
        <div className="text-center text-gray-400 py-12 text-sm">暂无色卡数据，上传图片后使用 IRISLOOM 提取</div>
      ) : (
        <PaletteAccordionRows items={items} />
      )}

      <GalleryModal
        isOpen={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        title="PALETTE"
        subtitle="全部色卡"
        items={items}
        bgColor="#F5F2EB"
        type="palette"
      />
    </section>
  );
};

function chunkRows<T>(arr: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < arr.length; i += size) rows.push(arr.slice(i, i + size));
  return rows;
}

function PaletteAccordionRows({ items }: { items: PaletteItem[] }) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const cols = isMobile ? 4 : 5;
  const rows = chunkRows(items.slice(0, HOME_LIMIT), cols);
  const [openId, setOpenId] = useState<Record<number, number>>({});

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-2 md:gap-3">
      {rows.map((row, rowIdx) => {
        const expandedId = openId[rowIdx] ?? row[0].id;
        return (
          <div key={rowIdx} className="flex gap-1 md:gap-1.5 h-[148px] md:h-[220px]">
            {row.map((item) => {
              const open = item.id === expandedId;
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onMouseEnter={() => setOpenId((s) => ({ ...s, [rowIdx]: item.id }))}
                  onClick={() => {
                    if (open) navigate(`/image/${item.id}`);
                    else setOpenId((s) => ({ ...s, [rowIdx]: item.id }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    if (open) navigate(`/image/${item.id}`);
                    else setOpenId((s) => ({ ...s, [rowIdx]: item.id }));
                  }}
                  className="relative overflow-hidden straight-border bg-white cursor-pointer min-w-0"
                  style={{
                    flexGrow: open ? 1.6 : 0,
                    flexShrink: 0,
                    flexBasis: open ? '0%' : '36px',
                    transition: 'flex-grow 0.5s cubic-bezier(0.22, 1, 0.36, 1), flex-basis 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <div className="flex h-full w-full">
                    <div
                      className="relative overflow-hidden min-w-0"
                      style={{
                        flex: open ? '1 1 auto' : '0 0 0px',
                        opacity: open ? 1 : 0,
                        transition: 'flex 0.5s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease',
                      }}
                    >
                      <img
                        src={item.image}
                        alt={item.title}
                        className={`absolute inset-0 w-full h-full ${item.crop ? 'object-contain' : 'object-cover'}`}
                        style={item.crop ? { objectPosition: `${item.crop.x + item.crop.w / 2}% 50%` } : undefined}
                      />
                      {item.crop ? <CropOverlay crop={item.crop} highlight={false} /> : null}
                    </div>
                    <div
                      className="h-full shrink-0"
                      style={{
                        width: open ? '30%' : '100%',
                        minWidth: 36,
                        transition: 'width 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    >
                      <StripeVis stripes={item.stripes} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
