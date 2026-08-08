import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { SectionTitle } from '@/src/components/SectionTitle';
import { CardDeck } from '@/src/components/CardDeck';
import { GalleryModal } from '@/src/components/GalleryModal';

const PAGE_SIZE = 50;

// Fallback images when DB is empty or unreachable
const FALLBACK_IMAGES = [
  { id: '1', image: '/archive_01.jpg.jpg', title: '藏地原生系列 01', author: 'IrisVista', views: 328 },
  { id: '3', image: '/real_tibetan_portrait.jpg', title: '藏地原生肖像 01', author: 'IrisVista', views: 512 },
];

export const PhotoArchive = () => {
  const navigate = useNavigate();
  const [images, setImages] = useState<{ id: string; image: string; title: string; author: string; views: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [galleryOpen, setGalleryOpen] = useState(false);

  useEffect(() => {
    async function fetchImages() {
      try {
        const { data, error } = await supabase
          .from('images')
          .select(`
            image_id,
            title,
            image_url,
            view_count,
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
          setImages(
            data.map((img: any) => ({
              id: String(img.image_id),
              image: img.image_url || '/archive_01.jpg.jpg',
              title: img.title || 'Untitled',
              author: (img.users as any)?.display_name || 'Anonymous',
              views: img.view_count || 0,
            }))
          );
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
    <section id="archive" className="py-10 px-4 md:px-6 bg-white">
      <SectionTitle
        title="PHOTO ARCHIVE"
        subtitle="摄影档案"
      />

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
