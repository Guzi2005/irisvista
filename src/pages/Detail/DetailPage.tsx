import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase, supabaseAdminInsert, supabaseAdminPatch, supabaseAdminQuery, supabaseAdminDelete } from '@/src/lib/supabase';
import { useAuth } from '@/src/contexts/AuthContext';
import { useColorMode } from '@/src/contexts/ColorModeContext';
import { hexToRgbArray } from '@/src/utils/colorUtils';
import { CommentList, CommentInput } from './CommentList';
import { AuthModal } from '@/src/components/AuthModal';
import { StripeVis } from '@/src/components/StripeVis';
import { CropOverlay } from '@/src/components/CropOverlay';
import type { StripeEntry, Comment } from '@/src/types';

interface DetailData {
  image_id: number;
  title: string;
  description: string | null;
  image_url: string;
  thumbnail_url: string | null;
  view_count: number;
  uploaded_at: string;
  authenticity_tag: string;
  user_name: string;
  stripes: StripeEntry[];
  children: { image_id: number; image_url: string; thumbnail_url: string | null; title: string | null; crop_x: number | null; crop_y: number | null; crop_w: number | null; crop_h: number | null }[];
  crop_x: number | null;
  crop_y: number | null;
  crop_w: number | null;
  crop_h: number | null;
}


function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('zh-CN', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
}

/**
 * Resolve Supabase Auth → DB users.user_id (INT).
 * Look up by email (the only unique cross-system identifier since the
 * deployed users table uses email as the cross-system identifier).
 * Auto-creates a users row via service_role if none exists.
 */
async function resolveUserId(authUser: { id: string; email?: string; user_metadata?: Record<string, any> }): Promise<number> {
  const meta = authUser.user_metadata || {};
  const email = authUser.email;
  const displayName = meta.display_name || meta.full_name || email?.split('@')[0] || 'user';
  const avatarUrl = meta.avatar_url || null;
  const username = meta.username || email?.split('@')[0] || `user_${authUser.id.substring(0, 8)}`;

  // 1. Try SELECT by email — use service_role to bypass RLS
  if (email) {
    const rows = await supabaseAdminQuery(
      `users?select=user_id&email=eq.${encodeURIComponent(email)}&limit=1`
    );
    if (rows && rows.length > 0) return rows[0].user_id;
  }

  // 2. No match → INSERT via service_role (bypasses RLS)
  //    username must be unique; add a short random suffix to avoid collision
  const safeUsername = username.length > 40
    ? username.substring(0, 40) + '_' + Math.random().toString(36).substring(2, 6)
    : username + '_' + Math.random().toString(36).substring(2, 6);
  const safeEmail = email || `${authUser.id.substring(0, 8)}@irisvista.local`;

  const insertedRows = await supabaseAdminInsert('users', {
    username: safeUsername,
    email: safeEmail,
    display_name: displayName,
    ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
  });

  if (!insertedRows || insertedRows.length === 0) {
    console.error('Failed to create user row: empty response');
    throw new Error('无法关联用户账户');
  }
  return (insertedRows[0] as { user_id: number }).user_id;
}

export const DetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState<DetailData | null>(null);
  const [activeImg, setActiveImg] = useState<string>('');
  // Map: child image_id → stripes_data (for switching stripes when clicking child thumbnails)
  const [childStripesMap, setChildStripesMap] = useState<Map<number, StripeEntry[]>>(new Map());
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentLoading, setCommentLoading] = useState(true);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const { fmt, mode } = useColorMode();
  const [fullscreen, setFullscreen] = useState(false);
  const [cropHighlight, setCropHighlight] = useState(false);
  const [currentDbUserId, setCurrentDbUserId] = useState<number | null>(null);

  // Expert rating states
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [expertScore, setExpertScore] = useState<number | null>(null);
  const [avgExpertScore, setAvgExpertScore] = useState<number | null>(null);
  const [expertReviewCount, setExpertReviewCount] = useState(0);
  const [expertReviewText, setExpertReviewText] = useState('');
  const [submittingExpertReview, setSubmittingExpertReview] = useState(false);
  const [expertCritiqueId, setExpertCritiqueId] = useState<number | null>(null);
  // All expert reviews for this image (with display_name)
  const [expertReviews, setExpertReviews] = useState<{ critique_id: number; user_id: number; display_name: string; authenticity_score: number; content: string; created_at: string }[]>([]);

  // Fetch main image data
  useEffect(() => {
    if (!id) return;
    const imageId = parseInt(id, 10);
    if (isNaN(imageId)) { setLoading(false); return; }

    async function fetchDetail() {
      // 1. Fetch the requested image (may be parent or child)
      let main: any;
      try {
        const rows = await supabaseAdminQuery(
          `images?select=image_id,title,description,image_url,thumbnail_url,view_count,uploaded_at,authenticity_tag,stripes_data,crop_x,crop_y,crop_w,crop_h,parent_id,user_id,users:user_id(display_name)&image_id=eq.${imageId}&limit=1`
        );
        if (!rows || rows.length === 0) {
          console.error('Image fetch failed: no rows returned (RLS or missing id)');
          setData(null);
          setLoading(false);
          return;
        }
        main = rows[0];
      } catch (err) {
        console.error('Image fetch failed:', err);
        setData(null);
        setLoading(false);
        return;
      }

      // 2. If this is a child image (特写图), fetch the parent for display source
      let displaySource = main; // image used for main display & stripes
      let thumbnailChildren: any[] = [];

      if (main.parent_id) {
        try {
          const parentRows = await supabaseAdminQuery(
            `images?select=image_id,title,description,image_url,thumbnail_url,view_count,uploaded_at,authenticity_tag,stripes_data,user_id,users:user_id(display_name)&image_id=eq.${main.parent_id}&limit=1`
          );
          if (parentRows && parentRows.length > 0) {
            displaySource = parentRows[0];
          }
        } catch (e) {
          // fall back to main if parent fetch fails
        }

        // Fetch all children of the parent (siblings + current child) — include stripes_data for per-child color stripes
        try {
          thumbnailChildren = await supabaseAdminQuery(
            `images?select=image_id,image_url,thumbnail_url,title,stripes_data,crop_x,crop_y,crop_w,crop_h&parent_id=eq.${main.parent_id}`
          );
        } catch (e) {
          // ignore
        }
      } else {
        // Parent image: fetch its children
        try {
          thumbnailChildren = await supabaseAdminQuery(
            `images?select=image_id,image_url,thumbnail_url,title,stripes_data,crop_x,crop_y,crop_w,crop_h&parent_id=eq.${imageId}`
          );
        } catch (e) {
          // ignore
        }
      }

      // Build child stripes map: each child may have its own stripes_data
      const csm = new Map<number, StripeEntry[]>();
      (thumbnailChildren || []).forEach((c: any) => {
        if (c.stripes_data && c.stripes_data.length > 0) {
          csm.set(c.image_id, c.stripes_data as StripeEntry[]);
        }
      });
      setChildStripesMap(csm);

      // Stripes — from display source (parent if child, else self)
      const stripesData: StripeEntry[] = displaySource.stripes_data || [];

      const result: DetailData = {
        image_id: main.image_id,
        title: main.title || 'Untitled',
        description: main.description,
        image_url: displaySource.image_url,
        thumbnail_url: displaySource.thumbnail_url,
        view_count: main.view_count || 0,
        uploaded_at: main.uploaded_at,
        authenticity_tag: main.authenticity_tag || '',
        user_name: (() => {
          const dn = (main.users as any)?.display_name;
          if (!dn || dn === '0' || /^\d+$/.test(String(dn))) {
            return main.user_id ? `用户 #${main.user_id}` : '匿名';
          }
          return dn;
        })(),
        stripes: stripesData,
        children: (thumbnailChildren || []) as any,
        crop_x: main.crop_x ?? null,
        crop_y: main.crop_y ?? null,
        crop_w: main.crop_w ?? null,
        crop_h: main.crop_h ?? null,
      };

      setData(result);
      setActiveImg(displaySource.image_url);
      setLoading(false);

      // Increment view count on the ACTUAL viewed image (child or parent)
      supabaseAdminPatch('images', { column: 'image_id', value: imageId }, { view_count: (main.view_count || 0) + 1 });
    }

    fetchDetail();
  }, [id]);

  // Resolve current auth user → DB user_id
  useEffect(() => {
    if (!user) { setCurrentDbUserId(null); return; }
    resolveUserId(user).then(id => setCurrentDbUserId(id)).catch(() => setCurrentDbUserId(null));
  }, [user]);

  // Fetch current user's roles (to determine if expert/admin)
  useEffect(() => {
    if (!user || !currentDbUserId) { setUserRoles([]); return; }
    async function fetchRoles() {
      try {
        const { data } = await supabase
          .from('user_roles')
          .select('roles(role_name)')
          .eq('user_id', currentDbUserId);
        const roles = (data || []).map((r: any) => r.roles?.role_name).filter(Boolean);
        setUserRoles(roles);
      } catch { setUserRoles([]); }
    }
    fetchRoles();
  }, [user, currentDbUserId]);

  // Fetch expert scores for this image
  useEffect(() => {
    if (!id || !data) return;
    const imageId = parseInt(id, 10);
    async function fetchExpertScores() {
      try {
        // 1. Get expert/admin role IDs
        const roleData = await supabaseAdminQuery(`roles?select=role_id&role_name=in.(expert,admin)`);
        const roleIds = (roleData || []).map((r: any) => r.role_id);
        if (roleIds.length === 0) return;

        // 2. Get user_ids with expert/admin roles
        const userRoleData = await supabaseAdminQuery(`user_roles?select=user_id&role_id=in.(${roleIds.join(',')})`);
        const expertUserIds = [...new Set((userRoleData || []).map((r: any) => r.user_id))];
        if (expertUserIds.length === 0) return;

        // 3. Get critiques from experts for this image
        const critiques = await supabaseAdminQuery(
          `critiques?select=critique_id,user_id,authenticity_score,content&image_id=eq.${imageId}&user_id=in.(${expertUserIds.join(',')})&order=created_at.desc`
        );

        // 4. Calculate average score
        const scores = (critiques || []).map((c: any) => c.authenticity_score).filter((s: any) => s != null);
        if (scores.length > 0) {
          const avg = scores.reduce((a: number, b: number) => a + b, 0) / scores.length;
          setAvgExpertScore(Math.round(avg * 10) / 10);
          setExpertReviewCount(scores.length);
        } else {
          setAvgExpertScore(null);
          setExpertReviewCount(0);
        }

        // 4.5 Fetch display_names for expert reviewers
        const expertIds = [...new Set((critiques || []).map((c: any) => c.user_id))] as number[];
        const expertUserMap = new Map<number, string>();
        if (expertIds.length > 0) {
          try {
            const usersData = await supabaseAdminQuery(
              `users?select=user_id,display_name&user_id=in.(${expertIds.join(',')})`
            );
            (usersData || []).forEach((u: any) => expertUserMap.set(u.user_id, u.display_name));
          } catch (e) { /* ignore */ }
        }

        // 4.6 Build expert reviews list
        const reviews = (critiques || [])
          .filter((c: any) => c.authenticity_score != null)
          .map((c: any) => ({
            critique_id: c.critique_id,
            user_id: c.user_id,
            display_name: expertUserMap.get(c.user_id) || `用户 #${c.user_id}`,
            authenticity_score: c.authenticity_score,
            content: c.content || '',
            created_at: c.created_at,
          }));
        setExpertReviews(reviews);

        // 5. Check if current user already rated
        if (currentDbUserId) {
          const myCritique = (critiques || []).find((c: any) => c.user_id === currentDbUserId);
          if (myCritique) {
            setExpertScore(myCritique.authenticity_score);
            setExpertReviewText(myCritique.content || '');
            setExpertCritiqueId(myCritique.critique_id);
          } else {
            setExpertScore(null);
            setExpertReviewText('');
            setExpertCritiqueId(null);
          }
        }
      } catch (e) { console.error('Fetch expert scores failed:', e); }
    }
    fetchExpertScores();
  }, [id, data, currentDbUserId]);

  // Build nested comment tree from flat list
  const buildCommentTree = useCallback((flat: Comment[], likedIds: Set<number>): Comment[] => {
    const map = new Map<number, Comment>();
    const roots: Comment[] = [];

    // First pass: create nodes
    flat.forEach(c => {
      map.set(c.comment_id, {
        ...c,
        likes_count: c.likes_count ?? 0,
        is_liked_by_me: likedIds.has(c.comment_id),
        replies: [],
      });
    });

    // Second pass: link parents
    flat.forEach(c => {
      const node = map.get(c.comment_id)!;
      if (c.parent_critique_id && map.has(c.parent_critique_id)) {
        const parent = map.get(c.parent_critique_id)!;
        parent.replies = parent.replies || [];
        parent.replies.push(node);
      } else {
        roots.push(node);
      }
    });

    return roots;
  }, []);

  // Fetch comments (service_role bypasses RLS read restrictions)
  // Fetch ALL comments (including replies) + current user's likes
  useEffect(() => {
    if (!id) return;
    const imageId = parseInt(id, 10);

    async function fetchComments() {
      try {
        setCommentError(null);

        // 1. Fetch critiques (no embed — FK missing on Supabase)
        const allData = await supabaseAdminQuery(
          `critiques?select=critique_id,image_id,user_id,parent_critique_id,content,created_at&image_id=eq.${imageId}&order=created_at.asc`
        );

        // 2. Batch query users for display_name
        const userIds = [...new Set(allData.map((c: any) => c.user_id).filter(Boolean))] as number[];
        const userMap = new Map<number, { display_name: string }>();
        if (userIds.length > 0) {
          try {
            const usersData = await supabaseAdminQuery(
              `users?select=user_id,display_name&user_id=in.(${userIds.join(',')})`
            );
            (usersData || []).forEach((u: any) => userMap.set(u.user_id, { display_name: u.display_name }));
          } catch (e) {
            // ignore user fetch errors
          }
        }

        // 3. Fetch current user's likes
        let likedIds = new Set<number>();
        if (user && currentDbUserId) {
          try {
            const likesData = await supabaseAdminQuery(
              `critique_likes?select=critique_id&user_id=eq.${currentDbUserId}`
            );
            likedIds = new Set(likesData.map((l: any) => l.critique_id));
          } catch (e) {
            // critique_likes table may not exist yet — safe to ignore
          }
        }

        const mapped: Comment[] = allData.map((c: any) => ({
          comment_id: c.critique_id,
          image_id: c.image_id,
          user_id: c.user_id,
          parent_critique_id: c.parent_critique_id,
          content: c.content,
          authenticity_score: c.authenticity_score,
          likes_count: c.likes_count ?? 0,
          created_at: c.created_at,
          users: c.user_id ? (userMap.get(c.user_id) ?? null) : null,
        }));

        setComments(buildCommentTree(mapped, likedIds));
      } catch (e: any) {
        console.error('Fetch comments failed:', e?.message || e);
        setCommentError(`评论加载失败 — ${e?.message || '未知错误'}`);
      } finally {
        setCommentLoading(false);
      }
    }

    fetchComments();
  }, [id, user, currentDbUserId, buildCommentTree]);

  // Refresh comments after posting / liking
  const refreshComments = useCallback(async () => {
    if (!id) return;
    const imageId = parseInt(id, 10);
    try {
      const allData = await supabaseAdminQuery(
        `critiques?select=critique_id,image_id,user_id,parent_critique_id,content,created_at&image_id=eq.${imageId}&order=created_at.asc`
      );

      // Batch query users for display_name
      const userIds = [...new Set(allData.map((c: any) => c.user_id).filter(Boolean))] as number[];
      const userMap = new Map<number, { display_name: string }>();
      if (userIds.length > 0) {
        try {
          const usersData = await supabaseAdminQuery(
            `users?select=user_id,display_name&user_id=in.(${userIds.join(',')})`
          );
          (usersData || []).forEach((u: any) => userMap.set(u.user_id, { display_name: u.display_name }));
        } catch (e) {
          // ignore
        }
      }

      let likedIds = new Set<number>();
      if (user && currentDbUserId) {
        try {
          const likesData = await supabaseAdminQuery(
            `critique_likes?select=critique_id&user_id=eq.${currentDbUserId}`
          );
          likedIds = new Set(likesData.map((l: any) => l.critique_id));
        } catch (e) {
          // ignore
        }
      }

      const mapped: Comment[] = allData.map((c: any) => ({
        comment_id: c.critique_id,
        image_id: c.image_id,
        user_id: c.user_id,
        parent_critique_id: c.parent_critique_id,
        content: c.content,
        authenticity_score: c.authenticity_score,
        likes_count: c.likes_count ?? 0,
        created_at: c.created_at,
        users: c.user_id ? (userMap.get(c.user_id) ?? null) : null,
      }));

      setComments(buildCommentTree(mapped, likedIds));
    } catch (e) {
      console.error('Refresh comments failed:', e);
    }
  }, [id, user, currentDbUserId, buildCommentTree]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-iris-gold border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const d = data;

  if (!d) {
    return (
      <div className="h-screen bg-white flex flex-col overflow-hidden">
        <div className="shrink-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100">
          <div className="max-w-7xl mx-auto px-4 md:px-8 h-11 flex items-center gap-4">
            <button onClick={() => navigate(-1)} className="text-sm text-gray-500 hover:text-iris-dark-brown transition-colors flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
              Back
            </button>
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">暂无数据</div>
      </div>
    );
  }

  const handleCommentSubmit = async (content: string, parentId?: number) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    if (!content.trim()) return;

    try {
      // Resolve Auth UUID → DB INT user_id
      const dbUserId = await resolveUserId(user);

      // Use service_role to bypass RLS on critiques table
      const payload: Record<string, unknown> = {
        image_id: d.image_id,
        user_id: dbUserId,
        content: content.trim(),
      };
      if (parentId) payload.parent_critique_id = parentId;

      const inserted = await supabaseAdminInsert('critiques', payload);

      // Optimistic update: show immediately before server refresh
      if (inserted && inserted.length > 0) {
        const row = inserted[0];
        const optimisticComment: Comment = {
          comment_id: row.critique_id,
          image_id: row.image_id,
          user_id: row.user_id,
          parent_critique_id: row.parent_critique_id,
          content: row.content,
          authenticity_score: row.authenticity_score,
          likes_count: 0,
          created_at: row.created_at,
          users: {
            display_name: user.user_metadata?.display_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '匿名',
            avatar_url: user.user_metadata?.avatar_url,
          },
        };
        // If it's a reply, don't do optimistic update (tree structure is complex)
        // Just refresh
        if (!parentId) {
          setComments(prev => [...prev, optimisticComment]);
        }
      }

      // Re-fetch from server to get complete data (including other users' comments)
      await refreshComments();
    } catch (err) {
      console.error('Comment submit error:', err);
      alert(err instanceof Error ? err.message : '评论发送失败');
    }
  };

  // Like / unlike a comment
  const handleLike = async (commentId: number, liked: boolean) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!currentDbUserId) return;

    try {
      if (liked) {
        // Like: insert into critique_likes, increment likes_count
        await supabaseAdminInsert('critique_likes', {
          critique_id: commentId,
          user_id: currentDbUserId,
        });
        await supabaseAdminPatch('critiques', { column: 'critique_id', value: commentId }, {
          likes_count: ((comments.find(c => c.comment_id === commentId)?.likes_count ?? 0) + 1)
        });
      } else {
        // Unlike: delete from critique_likes, decrement likes_count
        const deleteUrl = `critique_likes?critique_id=eq.${commentId}&user_id=eq.${currentDbUserId}`;
        await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/${deleteUrl}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY}`,
            'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
        });
        const currentCount = comments.find(c => c.comment_id === commentId)?.likes_count ?? 0;
        await supabaseAdminPatch('critiques', { column: 'critique_id', value: commentId }, {
          likes_count: Math.max(0, currentCount - 1)
        });
      }

      // Optimistic UI update
      setComments(prev => updateCommentLike(prev, commentId, liked));
    } catch (err) {
      console.error('Like error:', err);
    }
  };

  // Reply to a comment
  const handleReply = async (parentId: number, content: string) => {
    await handleCommentSubmit(content, parentId);
  };

  // Delete a comment (only own comments)
  const handleDeleteComment = async (commentId: number) => {
    if (!currentDbUserId) return;
    try {
      await supabaseAdminDelete('critiques', { column: 'critique_id', value: commentId });
      await refreshComments();
    } catch (err) {
      console.error('Delete comment failed:', err);
      alert('删除评论失败');
    }
  };

  // Expert / Admin: submit or update authenticity score
  const handleExpertReviewSubmit = async () => {
    if (!user || !currentDbUserId || !data || !expertScore) return;
    setSubmittingExpertReview(true);
    try {
      const content = expertReviewText.trim() || `专家评分: ${expertScore}/10`;
      if (expertCritiqueId) {
        // Update existing critique
        await supabaseAdminPatch('critiques', { column: 'critique_id', value: expertCritiqueId }, {
          authenticity_score: expertScore,
          content,
        });
      } else {
        // Insert new critique
        const inserted = await supabaseAdminInsert('critiques', {
          image_id: data.image_id,
          user_id: currentDbUserId,
          content,
          authenticity_score: expertScore,
        });
        if (inserted && inserted.length > 0) {
          setExpertCritiqueId(inserted[0].critique_id);
        }
      }
      // Refresh expert reviews list
      const imageId = parseInt(id!, 10);
      const roleData = await supabaseAdminQuery(`roles?select=role_id&role_name=in.(expert,admin)`);
      const roleIds = (roleData || []).map((r: any) => r.role_id);
      const userRoleData = await supabaseAdminQuery(`user_roles?select=user_id&role_id=in.(${roleIds.join(',')})`);
      const expertUserIds = [...new Set((userRoleData || []).map((r: any) => r.user_id))];
      const critiques = await supabaseAdminQuery(
        `critiques?select=critique_id,user_id,authenticity_score,content,created_at&image_id=eq.${imageId}&user_id=in.(${expertUserIds.join(',')})&order=created_at.desc`
      );
      const expertIds = [...new Set((critiques || []).map((c: any) => c.user_id))] as number[];
      const expertUserMap = new Map<number, string>();
      if (expertIds.length > 0) {
        const usersData = await supabaseAdminQuery(
          `users?select=user_id,display_name&user_id=in.(${expertIds.join(',')})`
        );
        (usersData || []).forEach((u: any) => expertUserMap.set(u.user_id, u.display_name));
      }
      const reviews = (critiques || [])
        .filter((c: any) => c.authenticity_score != null)
        .map((c: any) => ({
          critique_id: c.critique_id,
          user_id: c.user_id,
          display_name: expertUserMap.get(c.user_id) || `用户 #${c.user_id}`,
          authenticity_score: c.authenticity_score,
          content: c.content || '',
          created_at: c.created_at,
        }));
      setExpertReviews(reviews);
      const scores = (critiques || []).map((c: any) => c.authenticity_score).filter((s: any) => s != null);
      if (scores.length > 0) {
        const avg = scores.reduce((a: number, b: number) => a + b, 0) / scores.length;
        setAvgExpertScore(Math.round(avg * 10) / 10);
        setExpertReviewCount(scores.length);
      }
    } catch (err) {
      console.error('Expert review submit failed:', err);
      alert('评分提交失败');
    } finally {
      setSubmittingExpertReview(false);
    }
  };

  // Helper: recursively update like state in comment tree
  function updateCommentLike(tree: Comment[], commentId: number, liked: boolean): Comment[] {
    return tree.map(c => {
      if (c.comment_id === commentId) {
        return {
          ...c,
          is_liked_by_me: liked,
          likes_count: Math.max(0, (c.likes_count ?? 0) + (liked ? 1 : -1)),
        };
      }
      if (c.replies && c.replies.length > 0) {
        return { ...c, replies: updateCommentLike(c.replies, commentId, liked) };
      }
      return c;
    });
  }

  const handleCopyColor = (r: number, g: number, b: number, label: string) => {
    const colorStr = fmt(r, g, b);
    // Try modern Clipboard API first, fallback to textarea hack for HTTP/local env
    const doCopy = (text: string) => {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
      }
      // Fallback: temporary textarea
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      return new Promise<void>((resolve, reject) => {
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('execCommand copy failed'));
      });
    };
    doCopy(colorStr).then(() => {
      setCopiedHex(colorStr);
      setTimeout(() => setCopiedHex(null), 1500);
    }).catch(() => {
      // Final fallback: show color string in a temporary tooltip
      setCopiedHex(colorStr);
      setTimeout(() => setCopiedHex(null), 1500);
    });
  };

  return (
    <div className="min-h-[100dvh] md:h-screen bg-white flex flex-col overflow-x-hidden md:overflow-hidden">
      {/* Top bar */}
      <div className="shrink-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-11 flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="text-sm text-gray-500 hover:text-iris-dark-brown transition-colors flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Back
          </button>
          <span className="text-xs text-gray-400 uppercase tracking-widest font-bold">IrisVista</span>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 min-h-0 max-w-7xl mx-auto px-4 md:px-8 py-3 w-full">
        <div className="flex flex-col lg:flex-row gap-3 lg:h-full min-h-0">

          {/* ── LEFT BLOCK: 主图 + 特写缩略图 + 色卡 ── */}
          <div className="lg:w-[62%] flex flex-col min-h-0 gap-2 lg:h-full">

            {/* 主图大、色卡桌面在右侧、手机在底部 */}
            <div className="flex-1 min-h-[42vh] md:min-h-0 flex flex-col md:flex-row overflow-hidden">
              {/* Image */}
              <div className="flex-1 flex items-center justify-center relative group min-w-0 min-h-[38vh] md:min-h-0">
                {(() => {
                  // When activeImg is a child with crop data, center on crop X-axis midpoint
                  const activeChild = d.children.find(c => (c as any).image_url === activeImg);
                  const childCropX = activeChild ? (activeChild as any).crop_x : null;
                  const childCropW = activeChild ? (activeChild as any).crop_w : null;
                  const hasCrop = childCropX != null && childCropW != null && childCropW > 0;
                  const centerX = hasCrop ? childCropX + childCropW / 2 : null;
                  const objectPos = hasCrop ? `${centerX}% 50%` : undefined;
                  return (
                <img
                  src={activeImg}
                  alt={d.title}
                  className="max-h-[48vh] md:max-h-full md:h-full w-auto max-w-full object-contain cursor-zoom-in"
                  style={objectPos ? { objectPosition: objectPos } : undefined}
                  onClick={() => setFullscreen(true)}
                />
                  );
                })()}

                {/* Crop overlay — only when crop data exists AND we're showing the parent image */}
                {activeImg === d.image_url && d.crop_x != null && d.crop_y != null && d.crop_w != null && d.crop_h != null && (
                  <>
                    <CropOverlay
                      crop={{ x: d.crop_x, y: d.crop_y, w: d.crop_w, h: d.crop_h }}
                      highlight={cropHighlight}
                      showGuideLines={true}
                    />
                    {/* Hover hit zone on the crop area */}
                    <div
                      className="absolute cursor-default z-10"
                      style={{
                        left: `${d.crop_x}%`,
                        top: `${d.crop_y}%`,
                        width: `${d.crop_w}%`,
                        height: `${d.crop_h}%`,
                        pointerEvents: 'auto',
                      }}
                      onMouseEnter={() => setCropHighlight(true)}
                      onMouseLeave={() => setCropHighlight(false)}
                    />
                  </>
                )}

                {/* Fullscreen hint */}
                <button
                  onClick={() => setFullscreen(true)}
                  className="absolute top-3 right-3 w-8 h-8 bg-black/20 hover:bg-black/40 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  title="全屏查看"
                >
                  <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                  </svg>
                </button>
              </div>
              {/* Stripe column — bound to right side of image, equal height */}
              {/* Resolve stripes: if activeImg is a child image with its own stripes, use those; otherwise use parent/self stripes */}
              {(() => {
                // Find the child whose image_url matches activeImg
                const activeChild = d.children.find(c => (c as any).image_url === activeImg);
                const activeChildId = activeChild ? (activeChild as any).image_id : null;
                const childStripes = activeChildId ? childStripesMap.get(activeChildId) : undefined;
                const displayStripes = (childStripes && childStripes.length > 0) ? childStripes : d.stripes;
                if (displayStripes.length === 0) return null;
                return (
                <div
                  className="shrink-0 flex h-14 md:h-auto md:w-14"
                  onMouseEnter={() => d.crop_x != null && setCropHighlight(true)}
                  onMouseLeave={() => setCropHighlight(false)}
                >
                  {(() => {
                    const total = displayStripes.reduce((s, st) => s + st.ratio, 0) || 100;
                    return (
                      <div className="flex-1 flex flex-row md:flex-col">
                        {displayStripes.map((s, i) => {
                          const share = (s.ratio / total) * 100;
                          return (
                            <div
                              key={i}
                              className={`relative group/sc cursor-pointer flex-shrink-0 transition-transform active:scale-95 ${copiedHex === fmt(s.r, s.g, s.b) ? 'z-30' : ''}`}
                              style={{
                                width: undefined,
                                height: undefined,
                                flexBasis: `${share}%`,
                                backgroundColor: `rgb(${s.r},${s.g},${s.b})`,
                              }}
                              onClick={() => handleCopyColor(s.r, s.g, s.b, s.name)}
                              title={s.name}
                            >
                              {/* Click-to-copy tooltip: left side of stripe */}
                              <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 px-2 py-1 bg-gray-900 text-white text-[9px] whitespace-nowrap opacity-0 group-hover/sc:opacity-100 transition-opacity pointer-events-none z-20 font-mono">
                                <div>{copiedHex === fmt(s.r, s.g, s.b) ? '✓ 已复制' : fmt(s.r, s.g, s.b)}</div>
                                {s.name && <div className="text-gray-400 mt-0.5 font-sans">{s.name}</div>}
                              </div>
                              {/* Click ripple indicator */}
                              {copiedHex === fmt(s.r, s.g, s.b) && (
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                                  <div className="w-6 h-6 rounded-full bg-white/40 flex items-center justify-center animate-ping">
                                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                    </svg>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
                );
              })()}
            </div>

            {/* 特写缩略图条 */}
            {d.children.length > 0 && (
              <div className="shrink-0 flex gap-1 overflow-x-auto items-stretch" style={{ height: '64px' }}>
                {/* 主图本身作为第一张 */}
                <button
                  onClick={() => setActiveImg(d.image_url)}
                  className={`shrink-0 h-full aspect-square overflow-hidden border-2 transition-all ${
                    d.image_url === activeImg
                      ? 'border-iris-primary'
                      : 'border-transparent hover:border-gray-300'
                  }`}
                >
                  <img src={d.image_url} alt="" className="w-full h-full object-cover" />
                </button>
                {d.children.map((c, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveImg(c.image_url || c.thumbnail_url || '')}
                    className={`shrink-0 h-full aspect-square overflow-hidden border-2 transition-all ${
                      (c.image_url || c.thumbnail_url) === activeImg
                        ? 'border-iris-primary'
                        : 'border-transparent hover:border-gray-300'
                    }`}
                  >
                    <img src={c.image_url || c.thumbnail_url || ''} alt={c.title || ''} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ── RIGHT BLOCK: 信息 + 评论 ── */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto pr-1 scrollbar-hide">
              {/* 标题 & 元数据 */}
              <div className="pb-4 border-b border-gray-100">
                <h1 className="text-xl md:text-2xl font-bold text-iris-dark-brown leading-tight font-serif">
                  {d.title}
                </h1>

                {d.description && (
                  <p className="mt-2 text-sm text-gray-600 leading-relaxed whitespace-pre-line line-clamp-4">
                    {d.description}
                  </p>
                )}

                <div className="flex items-center gap-3 mt-3 text-[11px] text-gray-400">
                  <span className="flex items-center gap-1">
                    <span className="w-5 h-5 rounded-full bg-iris-primary/15 flex items-center justify-center text-[9px] font-bold text-iris-primary">
                      {(d.user_name || 'U')[0]}
                    </span>
                    {d.user_name}
                  </span>
                  <span>{d.view_count} views</span>
                  <span>{formatDate(d.uploaded_at)}</span>
                  {d.authenticity_tag && d.authenticity_tag !== 'unverified' && (
                    d.authenticity_tag.split(',').filter(t => t && t !== 'unverified').map(tag => {
                      const labelMap: Record<string, string> = {
                        authentic: '正宗传统', artifact: '文物/馆藏', modern: '现代复刻',
                        stage: '舞台/表演', travel_photo: '旅拍写真', exhibition: '博物馆展陈',
                        publication: '出版物', film_tv: '影视剧照', fashion: '时装走秀',
                        daily_wear: '常服', formal_wear: '礼服',
                      };
                      return (
                        <span key={tag} className="px-1.5 py-0.5 rounded-full bg-iris-primary/10 text-iris-primary font-semibold text-[10px]">
                          {labelMap[tag] || tag}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              {/* 专家评分 */}
              {(avgExpertScore !== null || userRoles.some(r => r === 'expert' || r === 'admin')) && (
                <div className="pt-4 border-b border-gray-100 pb-4">
                  <h4 className="text-xs font-bold text-iris-dark-brown uppercase tracking-widest mb-2.5">
                    EXPERT REVIEW
                  </h4>
                  {avgExpertScore !== null && (
                    <div className="flex items-center gap-2.5 mb-3">
                      <div className="flex gap-[3px]">
                        {Array.from({ length: 10 }).map((_, i) => (
                          <div key={i} className={`w-2 h-4 rounded-sm ${i < Math.round(avgExpertScore) ? 'bg-iris-gold/70' : 'bg-gray-200'}`} />
                        ))}
                      </div>
                      <span className="text-xs text-gray-500 font-medium">{avgExpertScore}/10</span>
                      <span className="text-[10px] text-gray-400">({expertReviewCount} 位专家)</span>
                    </div>
                  )}
                  {/* Individual expert reviews with text */}
                  {expertReviews.length > 0 && (
                    <div className="space-y-2.5 mb-4">
                      {expertReviews.map((review) => {
                        const isMyReview = review.user_id === currentDbUserId;
                        return (
                          <div
                            key={review.critique_id}
                            className={`flex items-start gap-2 ${isMyReview ? 'cursor-pointer hover:bg-iris-secondary/10 rounded-lg px-2 py-1 -mx-2 transition-colors' : ''}`}
                            onDoubleClick={() => {
                              if (isMyReview) {
                                setExpertScore(review.authenticity_score);
                                setExpertReviewText(review.content || '');
                                setExpertCritiqueId(null); // Force re-open input
                              }
                            }}
                            title={isMyReview ? '双击重新编辑' : ''}
                          >
                            <span className="font-medium text-iris-dark-brown shrink-0 mt-0.5 text-[13px]" style={{ fontFamily: "'Source Han Serif SC','Noto Serif SC','STSong','SimSun','宋体',serif" }}>
                              {review.display_name}
                            </span>
                            <div className="flex gap-[3px] shrink-0 mt-1">
                              {Array.from({ length: 10 }).map((_, i) => (
                                <span key={i} className={`block w-1.5 h-3.5 rounded-sm ${i < review.authenticity_score ? 'bg-iris-gold/70' : 'bg-gray-200'}`} />
                              ))}
                            </div>
                            <span className="text-xs text-gray-500 shrink-0 mt-0.5 font-medium">{review.authenticity_score}/10</span>
                            {review.content && review.content !== `专家评分: ${review.authenticity_score}/10` && (
                              <span className="text-gray-600 leading-relaxed text-[13px]" style={{ fontFamily: "'Source Han Serif SC','Noto Serif SC','STSong','SimSun','宋体',serif" }}>
                                — {review.content}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {userRoles.some(r => r === 'expert' || r === 'admin') && !expertCritiqueId && (
                    /* ── Not scored yet: full input form ── */
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-gray-500 shrink-0">你的评分:</span>
                        <div className="flex gap-[3px]">
                          {Array.from({ length: 10 }).map((_, i) => (
                            <button
                              key={i}
                              onClick={() => setExpertScore(i + 1)}
                              className={`w-2.5 h-5 rounded-sm transition-all ${
                                i < (expertScore || 0)
                                  ? 'bg-iris-gold scale-105'
                                  : 'bg-gray-200 hover:bg-gray-300'
                              }`}
                              title={`${i + 1} 分`}
                            />
                          ))}
                        </div>
                        <span className="text-xs font-bold text-iris-gold min-w-[28px]">{expertScore ?? '-'}/10</span>
                      </div>
                      <textarea
                        value={expertReviewText}
                        onChange={e => setExpertReviewText(e.target.value)}
                        onBlur={() => {
                          if (expertScore) handleExpertReviewSubmit();
                        }}
                        placeholder="可选：写下你的专业评价…"
                        rows={2}
                        className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-[12px] resize-none focus:outline-none focus:border-iris-primary/50 focus:ring-1 focus:ring-iris-primary/20 transition-colors bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* 评论 */}
              <div className="pt-4">
                <CommentList
                  comments={comments.filter(c => c.authenticity_score == null)}
                  loading={commentLoading}
                  error={commentError}
                  currentUserId={currentDbUserId}
                  onLike={handleLike}
                  onReply={handleReply}
                  onDelete={handleDeleteComment}
                />
                <CommentInput
                  onSubmit={(content) => handleCommentSubmit(content)}
                  user={user}
                  displayName={user?.user_metadata?.display_name || user?.user_metadata?.full_name || user?.email?.split('@')[0]}
                  avatarUrl={user?.user_metadata?.avatar_url}
                  onLoginClick={() => setAuthModalOpen(true)}
                />
              </div>
            </div>
          </div>

        </div>
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />

      {/* Fullscreen lightbox */}
      {fullscreen && (
        <div
          className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center"
          onClick={() => setFullscreen(false)}
        >
          <button
            onClick={() => setFullscreen(false)}
            className="absolute top-4 right-4 w-10 h-10 bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center transition-colors z-10"
            title="关闭"
          >
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
            <img
              src={activeImg}
              alt={d.title}
              className="max-w-[95vw] max-h-[95vh] object-contain"
            />
            {activeImg === d.image_url && d.crop_x != null && d.crop_y != null && d.crop_w != null && d.crop_h != null && (
              <CropOverlay
                crop={{ x: d.crop_x, y: d.crop_y, w: d.crop_w, h: d.crop_h }}
                highlight={true}
                showGuideLines={true}
                className="pointer-events-none"
              />
            )}
          </div>
        </div>
      )}

    </div>
  );
};
