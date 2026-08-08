import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { Navbar } from '@/src/components/Navbar';

interface GalleryImage {
  image_id: number;
  title: string | null;
  thumbnail_url: string | null;
  image_url: string;
  stripes_data: any[] | null;
}

interface GarmentType {
  garment_type_id: number;
  garment_name: string;
  pattern_type: string;
  description: string | null;
}

export const GarmentGalleryPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [garment, setGarment] = useState<GarmentType | null>(null);
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      if (!id) return;
      try {
        const gid = parseInt(id, 10);

        // Fetch garment type info
        const { data: gData, error: gErr } = await supabase
          .from('garment_types')
          .select('*')
          .eq('garment_type_id', gid)
          .single();

        if (gErr || !gData) {
          setError('服装类型不存在');
          setLoading(false);
          return;
        }
        setGarment(gData);

        // Fetch images linked to this garment type
        const { data: igData, error: igErr } = await supabase
          .from('image_garments')
          .select(`
            image_id,
            images (
              image_id,
              title,
              thumbnail_url,
              image_url,
              stripes_data
            )
          `)
          .eq('garment_type_id', gid)
          .order('image_id', { ascending: false })
          .limit(200);

        if (igErr) {
          setError(igErr.message);
          setLoading(false);
          return;
        }

        // Flatten the nested result
        const flat = (igData || [])
          .map((row: any) => row.images)
          .filter((img: any) => img !== null);

        setImages(flat);
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [id]);

  const patternLabel: Record<string, string> = {
    stripe: '条纹 (Stripe)',
    pleat: '褶皱 (Pleat)',
    patch: '拼布 (Patch)',
    block: '色块 (Block)',
    mixed: '混合 (Mixed)',
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex items-center justify-center">
        <div className="text-stone-400 text-sm">加载中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex flex-col items-center justify-center gap-4">
        <div className="text-stone-500 text-sm">{error}</div>
        <button
          onClick={() => navigate('/', { state: { scrollTo: 'quick-entry' } })}
          className="px-4 py-2 text-xs border border-stone-300 text-stone-500 hover:bg-stone-100 rounded"
        >
          返回首页
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F2EB]">
      <Navbar />

      {/* Header */}
      <div className="pt-28 pb-12 px-6 md:px-12">
        <div className="max-w-6xl mx-auto">
          <Link
            to="/?scrollTo=quick-entry"
            className="inline-flex items-center gap-1 text-stone-400 text-xs hover:text-stone-600 transition-colors mb-6"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M19 12H5m7-7l-7 7 7 7" />
            </svg>
            返回首页
          </Link>
          <h1 className="text-4xl font-serif text-stone-800 mb-3">
            {garment?.garment_name}
          </h1>
          <div className="flex items-center gap-4 text-xs text-stone-400">
            <span className="px-2 py-0.5 border border-stone-300 rounded-full">
              {garment ? patternLabel[garment.pattern_type] || garment.pattern_type : ''}
            </span>
            {garment?.description && (
              <span>{garment.description}</span>
            )}
            <span className="text-stone-300">·</span>
            <span>{images.length} 张图片</span>
          </div>
        </div>
      </div>

      {/* Grid */}
      {images.length === 0 ? (
        <div className="max-w-6xl mx-auto px-6 md:px-12 pb-24">
          <div className="text-center py-24">
            <div className="text-stone-300 text-5xl mb-4">◇</div>
            <p className="text-stone-400 text-sm">该服装类型下暂无图片</p>
            <p className="text-stone-300 text-xs mt-1">上传图片时关联 "{garment?.garment_name}" 后即可在这里看到</p>
          </div>
        </div>
      ) : (
        <div className="max-w-6xl mx-auto px-6 md:px-12 pb-24">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {images.map((img) => (
              <div
                key={img.image_id}
                className="group relative aspect-[3/4] rounded overflow-hidden border border-stone-200 cursor-pointer bg-stone-200 hover:shadow-lg transition-all duration-300"
                onClick={() => navigate(`/image/${img.image_id}`)}
              >
                <img
                  src={img.thumbnail_url || img.image_url}
                  alt={img.title || ''}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                />
                {/* Stripe overlay if available */}
                {img.stripes_data && img.stripes_data.length > 0 && (
                  <div className="absolute bottom-0 left-0 right-0 flex h-1.5">
                    {img.stripes_data.slice(0, 8).map((s: any, i: number) => (
                      <div
                        key={i}
                        style={{
                          flex: s.ratio || 1,
                          background: `rgb(${s.r},${s.g},${s.b})`,
                        }}
                      />
                    ))}
                  </div>
                )}
                {/* Title overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="absolute bottom-0 left-0 right-0 p-3 translate-y-2 group-hover:translate-y-0 opacity-0 group-hover:opacity-100 transition-all duration-300">
                  <p className="text-white text-xs font-serif truncate">
                    {img.title || '无标题'}
                  </p>
                  {img.stripes_data && (
                    <p className="text-white/60 text-[10px]">{img.stripes_data.length} 条色带</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
