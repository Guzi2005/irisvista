import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { SectionTitle } from '@/src/components/SectionTitle';
import { CardDeck } from '@/src/components/CardDeck';
import { GalleryModal } from '@/src/components/GalleryModal';
import { getGuestDrafts, subscribeGuestDrafts } from '@/src/lib/guestStore';
import type { StripeEntry } from '@/src/types';

const PAGE_SIZE = 50;

type ArchiveItem = {
  id: string;
  image: string;
  title: string;
  author: string;
  views: number;
  stripes?: StripeEntry[];
};

// Fallback images when DB is empty or unreachable
const FALLBACK_IMAGES: ArchiveItem[] = [
  {
    id: '1',
    image: '/archive_01.jpg.jpg',
    title: '藏地原生系列 01',
    author: 'IrisVista',
    views: 328,
    stripes: [
      { r: 64, g: 140, b: 145, ratio: 30, name: '藏青绿' },
      { r: 197, g: 183, b: 137, ratio: 25, name: '高原米黄' },
      { r: 173, g: 76, b: 78, ratio: 20, name: '藏红' },
    ],
  },
  {
    id: '3',
    image: '/real_tibetan_portrait.jpg',
    title: '藏地原生肖像 01',
    author: 'IrisVista',
    views: 512,
    stripes: [
      { r: 39, g: 116, b: 88, ratio: 30, name: '藏域翠绿' },
      { r: 232, g: 212, b: 184, ratio: 25, name: '暖米白' },
      { r: 17, g: 24, b: 39, ratio: 15, name: '玄黑' },
    ],
  },
];

export const PhotoArchive = () => {
  const navigate = useNavigate();
  const [images, setImages] = useState<ArchiveItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [guestDrafts, setGuestDrafts] = useState(getGuestDrafts());

  useEffect(() => subscribeGuestDrafts(() => setGuestDrafts([...getGuestDrafts()])), []);

  useEffect(() => {
    async function fetchImages() {
      try {
        const { data, error } = await supabase
          .from('images')
          .select(`
            image_id,
            title,
            image_url,
            thumbnail_url,
            view_count,
            stripes_data,
            uploaded_at,
            user_id,
            users:user_id(display_name)
          `)
          .is('parent_id', null)
          .order('uploaded_at', { ascending: false })
          .limit(PAGE_SIZE);

        if (error) {
          console.warn('PhotoArchive DB query failed, using fallback:', error.message);
          setImages(FALLBACK_IMAGES);
        } else if (data && data.length > 0) {
          const mapped: ArchiveItem[] = data.map((img: any) => ({
            id: String(img.image_id),
            image: img.thumbnail_url || img.image_url || '/archive_01.jpg.jpg',
            title: img.title || 'Untitled',
            author: (img.users as any)?.display_name || 'Anonymous',
            views: img.view_count || 0,
            stripes: Array.isArray(img.stripes_data) ? img.stripes_data : [],
          }));
          setImages(mapped);

          const parentIds = data.map((img: any) => img.image_id);
          try {
            const { data: kids } = await supabase
              .from('images')
              .select('parent_id, stripes_data')
              .in('parent_id', parentIds)
              .not('stripes_data', 'is', null)
              .limit(120);
            if (kids && kids.length > 0) {
              const byParent = new Map<string, StripeEntry[]>();
              kids.forEach((k: any) => {
                const pid = String(k.parent_id);
                const extra = Array.isArray(k.stripes_data) ? (k.stripes_data as StripeEntry[]) : [];
                if (!extra.length) return;
                byParent.set(pid, [...(byParent.get(pid) || []), ...extra].slice(0, 8));
              });
              if (byParent.size > 0) {
                setImages((prev) =>
                  prev.map((img) => {
                    const extra = byParent.get(img.id);
                    if (!extra?.length) return img;
                    return { ...img, stripes: [...(img.stripes || []), ...extra].slice(0, 8) };
                  })
                );
              }
            }
          } catch {
            // child stripes are decorative — ignore fetch errors
          }
        } else {
          console.log('PhotoArchive: no parent images found, using fallback');
          setImages(FALLBACK_IMAGES);
        }
      } catch (err) {
        console.warn('PhotoArchive fetch error, using fallback:', err);
        setImages(FALLBACK_IMAGES);
      }
      setLoading(false);
    }

    fetchImages();
  }, []);

  if (loading) {
    return (
      <section id="archive" className="py-24 px-6 md:px-12 bg-white">
        <SectionTitle title="PHOTO ARCHIVE" subtitle="摄影档案" />
        <div className="text-center text-gray-400 py-12">Loading...</div>
      </section>
    );
  }

  return (
    <section id="archive" className="py-10 px-4 md:px-6 bg-white scroll-mt-16">
      <SectionTitle
        title="PHOTO ARCHIVE"
        subtitle="摄影档案"
      />

      {guestDrafts.length > 0 && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3">
          <p className="text-[11px] text-amber-800 font-medium mb-2">游客本机草稿（刷新后消失，未进入公共档案）</p>
          <div className="flex gap-3 overflow-x-auto">
            {guestDrafts.map((draft) => (
              <div key={draft.id} className="shrink-0 w-24">
                <img src={draft.image} alt={draft.title} className="w-24 h-32 object-cover rounded" />
                <p className="text-[10px] text-amber-900 mt-1 truncate">{draft.title}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <CardDeck
        items={images}
        onItemClick={(id) => navigate(`/image/${id}`)}
        onViewMore={() => setGalleryOpen(true)}
      />

      <GalleryModal
        isOpen={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        title="PHOTO ARCHIVE"
        subtitle="全部摄影"
        items={images.map(img => ({
          id: Number(img.id),
          title: img.title,
          image: img.image,
          author: img.author,
          views: img.views,
        }))}
        bgColor="#FFFFFF"
        type="photo"
      />
    </section>
  );
};
