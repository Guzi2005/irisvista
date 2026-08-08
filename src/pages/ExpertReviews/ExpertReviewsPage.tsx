import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { SectionTitle } from '@/src/components/SectionTitle';
import { ArrowLeft, Quote } from 'lucide-react';

interface CritiqueItem {
  critique_id: number;
  content: string;
  image_id: number;
  user_id: number;
  parent_critique_id: number | null;
  authenticity_score: number | null;
  created_at: string;
  // Joined
  image_title?: string;
  image_url?: string;
  display_name?: string;
  avatar_url?: string;
  role_label?: string;
}

export const ExpertReviewsPage = () => {
  const [reviews, setReviews] = useState<CritiqueItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchExpertReviews() {
      try {
        // Step 1: Get expert role_id from roles table
        const { data: rolesData } = await supabase
          .from('roles')
          .select('role_id, role_name')
          .in('role_name', ['expert', 'admin']);

        const expertRoleIds = (rolesData || []).map((r: any) => r.role_id);
        if (expertRoleIds.length === 0) {
          setReviews([]);
          setLoading(false);
          return;
        }

        // Step 2: Get user_ids that have expert/admin roles
        const { data: userRolesData } = await supabase
          .from('user_roles')
          .select('user_id')
          .in('role_id', expertRoleIds);

        const expertUserIds = [...new Set((userRolesData || []).map((r: any) => r.user_id))];
        if (expertUserIds.length === 0) {
          setReviews([]);
          setLoading(false);
          return;
        }

        // Step 3: Get critiques from expert users
        const { data: critiquesData } = await supabase
          .from('critiques')
          .select('critique_id, content, image_id, user_id, parent_critique_id, authenticity_score, created_at')
          .in('user_id', expertUserIds)
          .is('parent_critique_id', null) // Only top-level critiques (not replies)
          .order('created_at', { ascending: false })
          .limit(50);

        const critiques = (critiquesData || []) as CritiqueItem[];
        if (critiques.length === 0) {
          setReviews([]);
          setLoading(false);
          return;
        }

        // Step 4: Enrich with image and user info
        const imageIds = [...new Set(critiques.map(c => c.image_id))];
        const userIds = [...new Set(critiques.map(c => c.user_id))];

        const [imgRes, userRes, userRolesRes] = await Promise.all([
          supabase.from('images').select('image_id, title, thumbnail_url').in('image_id', imageIds),
          supabase.from('users').select('user_id, display_name, avatar_url').in('user_id', userIds),
          supabase.from('user_roles').select('user_id, role_id').in('user_id', userIds),
        ]);

        const imgMap = new Map((imgRes.data || []).map((i: any) => [i.image_id, i]));
        const userMap = new Map((userRes.data || []).map((u: any) => [u.user_id, u]));

        // Build role label map: user_id -> primary role label
        const roleIdMap = new Map((rolesData || []).map((r: any) => [r.role_id, r.role_name]));
        const userRoleLabelMap = new Map<number, string>();
        for (const ur of (userRolesRes.data || [])) {
          const label = roleIdMap.get(ur.role_id);
          if (label === 'expert') {
            userRoleLabelMap.set(ur.user_id, '认证专家');
          } else if (label === 'admin' && !userRoleLabelMap.has(ur.user_id)) {
            userRoleLabelMap.set(ur.user_id, '管理员');
          }
        }

        const enriched = critiques.map(c => ({
          ...c,
          image_title: (imgMap.get(c.image_id) as any)?.title,
          image_url: (imgMap.get(c.image_id) as any)?.thumbnail_url,
          display_name: (userMap.get(c.user_id) as any)?.display_name || '匿名用户',
          avatar_url: (userMap.get(c.user_id) as any)?.avatar_url,
          role_label: userRoleLabelMap.get(c.user_id) || '用户',
        }));

        setReviews(enriched);
      } catch (e) {
        console.error('Failed to fetch expert reviews:', e);
        setReviews([]);
      } finally {
        setLoading(false);
      }
    }

    fetchExpertReviews();
  }, []);

  // Generate initials from name
  const getInitials = (name: string) => {
    if (/[\u4e00-\u9fff]/.test(name)) return name.slice(-2);
    return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  };

  // Generate consistent color from name
  const nameToColor = (name: string) => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 40%, 35%)`;
  };

  return (
    <div className="min-h-screen bg-[#0f1117] pt-24 pb-16 px-6 md:px-12">
      <div className="max-w-5xl mx-auto">
        <Link to="/?scrollTo=quick-entry" className="inline-flex items-center gap-2 text-white/40 hover:text-white/70 text-sm mb-6 transition-colors">
          <ArrowLeft size={16} /> 返回首页
        </Link>

        <SectionTitle title="EXPERT REVIEWS" subtitle="专家点评" className="border-white/10" />

        {loading ? (
          <div className="text-gray-500 text-sm">加载中...</div>
        ) : reviews.length === 0 ? (
          <div className="text-center py-20">
            <Quote size={48} className="text-white/10 mx-auto mb-4" />
            <p className="text-white/30 text-sm">暂无专家点评</p>
            <p className="text-white/20 text-xs mt-2">认证专家的评论将聚合在此展示</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {reviews.map((review) => (
              <div
                key={review.critique_id}
                className="rounded-xl border border-white/8 bg-[#16181f] p-6 flex flex-col gap-4 hover:border-white/15 transition-all group"
              >
                {/* Quote icon + review content */}
                <div className="flex gap-3">
                  <Quote size={18} className="text-iris-primary/30 flex-shrink-0 mt-0.5" />
                  <p className="text-gray-300 text-sm leading-relaxed italic">
                    {review.content}
                  </p>
                </div>

                {/* Authenticity score badge */}
                {review.authenticity_score && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold tracking-wider text-iris-gold/70 uppercase">正宗度评分</span>
                    <div className="flex gap-0.5">
                      {Array.from({ length: 10 }, (_, i) => (
                        <div
                          key={i}
                          className={`w-1.5 h-3 rounded-sm ${i < review.authenticity_score! ? 'bg-iris-gold/60' : 'bg-white/10'}`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-white/40">{review.authenticity_score}/10</span>
                  </div>
                )}

                {/* Bottom: reviewer info + reviewed object */}
                <div className="flex items-center justify-between mt-auto pt-4 border-t border-white/5">
                  {/* Reviewer */}
                  <div className="flex items-center gap-3">
                    {review.avatar_url ? (
                      <img src={review.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" />
                    ) : (
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white/80"
                        style={{ background: nameToColor(review.display_name || '匿名') }}
                      >
                        {getInitials(review.display_name || '匿名')}
                      </div>
                    )}
                    <div>
                      <p className="text-white text-sm font-medium">{review.display_name}</p>
                      {review.role_label && (
                        <p className="text-iris-primary/60 text-[10px] font-semibold tracking-wider uppercase">{review.role_label}</p>
                      )}
                    </div>
                  </div>

                  {/* Reviewed object */}
                  {review.image_title && (
                    <Link
                      to={`/image/${review.image_id}`}
                      className="flex items-center gap-2 text-white/30 group-hover:text-white/50 transition-colors"
                    >
                      {review.image_url && (
                        <img src={review.image_url} alt="" className="w-7 h-7 rounded object-cover" />
                      )}
                      <span className="text-[11px] max-w-[100px] truncate">{review.image_title}</span>
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
