import React, { useEffect, useRef, useState } from 'react';
import { SectionTitle } from '@/src/components/SectionTitle';
import { supabase } from '@/src/lib/supabase';
import { useIsMobile } from '@/src/lib/useIsMobile';
import { cn } from '@/src/lib/utils';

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

function getInitial(host: string | null): string {
  if (!host) return '?';
  const domain = host.replace(/^https?:\/\//, '').split('/')[0];
  return domain.charAt(0).toUpperCase();
}

function hostToHue(host: string | null): number {
  if (!host) return 200;
  let hash = 0;
  for (let i = 0; i < host.length; i++) {
    hash = host.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % 360;
}

function storageBase(): string {
  return String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
}

/** Turn DB cover values into a loadable URL (storage public path or site-relative). */
function resolveCoverUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  if (!t) return null;
  if (/^(data|blob):/i.test(t)) return t;
  if (/^(https?:)?\/\//i.test(t)) return t.startsWith('//') ? `https:${t}` : t;

  const base = storageBase();
  const path = t.replace(/^\/+/, '');

  if (path.startsWith('storage/v1/object/public/')) {
    return base ? `${base}/${path}` : `/${path}`;
  }
  if (path.startsWith('storage/v1/object/images/')) {
    return base ? `${base}/${path.replace('storage/v1/object/images/', 'storage/v1/object/public/images/')}` : `/${path}`;
  }
  if (path.startsWith('object/public/')) {
    return base ? `${base}/storage/v1/${path}` : `/${path}`;
  }
  if (path.startsWith('images/')) {
    return base ? `${base}/storage/v1/object/public/${path}` : `/${path}`;
  }
  const friendIdx = path.indexOf('friendlinks/');
  if (friendIdx >= 0) {
    const rest = path.slice(friendIdx);
    return base ? `${base}/storage/v1/object/public/images/${rest}` : `/${rest}`;
  }

  return t.startsWith('/') ? t : `/${t}`;
}

const LOCAL_COVERS: Array<{ re: RegExp; src: string }> = [
  { re: /lithuan|lietuv|vilnius/i, src: '/friendlink_lithuania.jpg' },
  { re: /polan|polish|polska|warsaw|krak[oó]w/i, src: '/friendlink_polish.png' },
  { re: /slovak|slovensk|bratislava/i, src: '/friendlink_slovakia.jpg' },
];

function localCoverFor(article: Article): string | null {
  const blob = `${article.title} ${article.host ?? ''} ${article.url} ${article.og_image_url ?? ''}`;
  for (const c of LOCAL_COVERS) {
    if (c.re.test(blob)) return c.src;
  }
  const file = (article.og_image_url || '').split('/').pop() || '';
  if (/^friendlink_/i.test(file)) return `/${file}`;
  return null;
}

const FriendCover: React.FC<{ article: Article; className?: string }> = ({ article, className }) => {
  const [src, setSrc] = useState<string | null>(() => resolveCoverUrl(article.og_image_url) || localCoverFor(article));
  const [failed, setFailed] = useState(!(article.og_image_url || localCoverFor(article)));

  useEffect(() => {
    const next = resolveCoverUrl(article.og_image_url) || localCoverFor(article);
    setSrc(next);
    setFailed(!next);
  }, [article]);

  const hue = hostToHue(article.host);
  const initial = getInitial(article.host);

  if (failed || !src) {
    return (
      <div
        className="w-full h-full flex items-center justify-center"
        style={{ background: `linear-gradient(135deg, hsl(${hue}, 30%, 18%), hsl(${hue}, 20%, 10%))` }}
      >
        <span className="text-3xl md:text-6xl font-serif opacity-30" style={{ color: `hsl(${hue}, 50%, 70%)` }}>
          {initial}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={article.title}
      className={className}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        const loc = localCoverFor(article);
        if (loc && src !== loc) setSrc(loc);
        else setFailed(true);
      }}
    />
  );
};

export const ArticlesSection = () => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const isMobile = useIsMobile();
  const gridRef = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<Record<number, number>>({});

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

  useEffect(() => {
    if (!isMobile || articles.length === 0) return;
    const update = () => {
      const root = gridRef.current;
      if (!root) return;
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const next: Record<number, number> = {};
      root.querySelectorAll<HTMLElement>('[data-link-id]').forEach((el) => {
        const r = el.getBoundingClientRect();
        const dx = (r.left + r.width / 2 - cx) / (window.innerWidth * 0.55);
        const dy = (r.top + r.height / 2 - cy) / (window.innerHeight * 0.55);
        const d = Math.sqrt(dx * dx + dy * dy * 0.7);
        next[Number(el.dataset.linkId)] = Math.max(0, 1 - d);
      });
      setFocus(next);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [isMobile, articles]);

  if (loading) {
    return (
      <section id="articles" className="py-12 md:py-24 px-3 md:px-12 bg-[#1a1a1a] text-white">
        <SectionTitle title="FRIEND LINKS" subtitle="友链" />
        <div className="max-w-6xl mx-auto text-center text-white/30 text-sm">加载中...</div>
      </section>
    );
  }

  if (articles.length === 0) {
    return null;
  }

  return (
    <section id="articles" className="py-12 md:py-24 px-3 md:px-12 bg-[#1a1a1a] text-white">
      <SectionTitle title="FRIEND LINKS" subtitle="友链" />
      <div
        ref={gridRef}
        className="max-w-6xl mx-auto grid grid-cols-3 gap-1.5 md:gap-6"
      >
        {articles.map(article => {
          const t = isMobile
            ? (focus[article.friend_link_id] ?? (Object.keys(focus).length ? 0 : 1))
            : 1;
          return (
            <a
              key={article.friend_link_id}
              data-link-id={article.friend_link_id}
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col straight-border magazine-card-hover group cursor-pointer bg-white/5 border-white/5 no-underline overflow-hidden transition-[filter,opacity,transform] duration-500 ease-out"
              style={isMobile ? {
                opacity: 0.28 + t * 0.72,
                filter: `grayscale(${(1 - t) * 0.92}) saturate(${0.22 + t * 0.9})`,
                transform: `scale(${0.97 + t * 0.03})`,
              } : undefined}
            >
              <div className="aspect-[5/4] md:aspect-[4/3] overflow-hidden relative">
                <FriendCover
                  article={article}
                  className={cn(
                    'w-full h-full object-cover transition-all duration-700',
                    !isMobile && 'grayscale group-hover:grayscale-0 group-hover:scale-105'
                  )}
                />
                <div className="absolute bottom-0 left-0 right-0 px-1.5 md:px-4 py-1 md:py-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
                  <span className="text-[8px] md:text-[10px] text-white/70 font-mono tracking-wide truncate block">
                    {article.host}
                  </span>
                </div>
              </div>

              <div className="p-2 md:p-6 flex-1 flex flex-col">
                <span className="text-[8px] md:text-[10px] font-bold text-iris-gold uppercase tracking-widest mb-1 md:mb-2 block truncate">
                  {article.category || 'Recommended'}
                </span>
                <h3
                  className="text-[11px] md:text-base font-serif text-white/90 leading-snug flex-1"
                  style={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {article.title}
                </h3>
                {article.summary && (
                  <p className="hidden md:block text-xs text-white/40 mt-3 line-clamp-2">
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
