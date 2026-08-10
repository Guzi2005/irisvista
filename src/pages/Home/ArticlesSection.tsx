import React, { useEffect, useState } from 'react';
import { SectionTitle } from '@/src/components/SectionTitle';
import { supabase } from '@/src/lib/supabase';

interface Article {
  friend_link_id: number;
  title: string;
  url: string;
  host: string | null;
  og_image_url: string | null;
  summary: string | null;
  category: string | null;
  added_at: string;
}

/** Extract first letter from host for fallback avatar */
function getInitial(host: string | null): string {
  if (!host) return '?';
  const domain = host.replace(/^https?:\/\//, '').split('/')[0];
  return domain.charAt(0).toUpperCase();
}

/** Generate a consistent hue from host string */
function hostToHue(host: string | null): number {
  if (!host) return 200;
  let hash = 0;
  for (let i = 0; i < host.length; i++) {
    hash = host.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % 360;
}

export const ArticlesSection = () => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('friend_links')
          .select('*')
          .order('added_at', { ascending: false })
          .limit(50);
        if (cancelled) return;
        if (error) {
          console.error('Failed to fetch articles:', error);
        }
        setArticles((data || []) as Article[]);
      } catch (err) {
        console.error('Failed to fetch articles:', err);
        if (!cancelled) setArticles([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <section id="articles" className="py-24 px-6 md:px-12 bg-[#1a1a1a] text-white">
        <SectionTitle title="FRIEND LINKS" subtitle="友链" />
        <div className="max-w-6xl mx-auto text-center text-white/30 text-sm">加载中...</div>
      </section>
    );
  }

  if (articles.length === 0) {
    return null;
  }

  return (
    <section id="articles" className="py-24 px-6 md:px-12 bg-[#1a1a1a] text-white">
      <SectionTitle title="FRIEND LINKS" subtitle="友链" />
      <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
        {articles.map(article => {
          const initial = getInitial(article.host);
          const hue = hostToHue(article.host);
          const hasImage = article.og_image_url;

          return (
            <a
              key={article.friend_link_id}
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col straight-border magazine-card-hover group cursor-pointer bg-white/5 border-white/5 no-underline overflow-hidden"
            >
              {/* Card Cover */}
              <div
                className="aspect-[4/3] overflow-hidden relative"
                style={{
                  background: hasImage
                    ? undefined
                    : `linear-gradient(135deg, hsl(${hue}, 30%, 18%), hsl(${hue}, 20%, 10%))`,
                }}
              >
                {hasImage ? (
                  <img
                    src={article.og_image_url!}
                    alt={article.title}
                    className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span
                      className="text-6xl font-serif opacity-30 group-hover:opacity-60 transition-opacity duration-500"
                      style={{ color: `hsl(${hue}, 50%, 70%)` }}
                    >
                      {initial}
                    </span>
                  </div>
                )}
                {/* Host badge overlay */}
                <div className="absolute bottom-0 left-0 right-0 px-4 py-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
                  <span className="text-[10px] text-white/70 font-mono tracking-wide">
                    {article.host}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-6 flex-1 flex flex-col">
                <span className="text-[10px] font-bold text-iris-gold uppercase tracking-widest mb-2 block">
                  {article.category || 'Recommended'}
                </span>
                <h3
                  className="text-base font-serif text-white/90 leading-snug flex-1"
                  style={{
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {article.title}
                </h3>
                {article.summary && (
                  <p
                    className="text-xs text-white/40 mt-3 line-clamp-2"
                    style={{
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {article.summary}
                  </p>
                )}
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
};
