import React, { useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { LogIn, Send, Heart, MessageCircle, Trash2 } from 'lucide-react';
import type { Comment } from '@/src/types';

interface CommentListProps {
  comments: Comment[];
  loading?: boolean;
  error?: string | null;
  currentUserId?: number | null;
  onLike: (commentId: number, liked: boolean) => void;
  onReply: (parentId: number, content: string) => void;
  onDelete: (commentId: number) => void;
}

function timeAgo(dateStr: string): string {
  const now = Date.now();
  // DB stores TIMESTAMP WITHOUT TZ (UTC); append 'Z' so JS parses as UTC not local
  const then = new Date(dateStr.endsWith('Z') || dateStr.includes('+') ? dateStr : dateStr + 'Z').getTime();
  if (isNaN(then)) return '';
  const diff = now - then;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(dateStr).toLocaleDateString('zh-CN');
}

/* ---------- Single Comment Item ---------- */

interface CommentItemProps {
  comment: Comment;
  currentUserId?: number | null;
  onLike: (commentId: number, liked: boolean) => void;
  onReply: (parentId: number, content: string) => void;
  onDelete: (commentId: number) => void;
  depth?: number;
}

const CommentItem: React.FC<CommentItemProps> = ({
  comment,
  currentUserId,
  onLike,
  onReply,
  onDelete,
  depth = 0,
}) => {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  const isMyComment = comment.user_id === currentUserId;
  const hasLiked = comment.is_liked_by_me ?? false;
  const likeCount = comment.likes_count ?? 0;

  const handleReplySubmit = async () => {
    const trimmed = replyText.trim();
    if (!trimmed || submittingReply) return;
    setSubmittingReply(true);
    try {
      await onReply(comment.comment_id, trimmed);
      setReplyText('');
      setReplyOpen(false);
    } finally {
      setSubmittingReply(false);
    }
  };

  return (
    <div className={depth > 0 ? 'ml-6 pl-4 border-l border-stone-200/50 mt-2' : ''}>
      <div className="flex gap-2.5 group">
        {/* Avatar */}
        {comment.users?.avatar_url ? (
          <img
            src={comment.users.avatar_url}
            alt=""
            className="w-7 h-7 rounded-full object-cover shrink-0 border border-gray-200"
          />
        ) : (
          <div className="w-7 h-7 rounded-full bg-iris-primary/15 flex items-center justify-center shrink-0 text-[11px] font-bold text-iris-primary">
            {(comment.users?.display_name || 'U')[0]}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-[13px] font-semibold text-iris-dark-brown">
              {comment.users?.display_name || '匿名用户'}
            </span>
            <span className="text-[10px] text-gray-400">{timeAgo(comment.created_at)}</span>
          </div>
          <p className="text-[13px] text-gray-700 mt-0.5 leading-relaxed">{comment.content}</p>

          {/* Action row — below content, on its own line */}
          <div className="flex items-center justify-between mt-1.5">
            <div className="flex items-center gap-3">
              <button
                onClick={() => onLike(comment.comment_id, !hasLiked)}
                className={`flex items-center gap-1 text-[11px] transition-all ${
                  hasLiked
                    ? 'text-red-500'
                    : 'text-gray-400 hover:text-red-400'
                }`}
                title={hasLiked ? '取消赞' : '点赞'}
              >
                <Heart size={12} className={hasLiked ? 'fill-current' : ''} />
                <span className="tabular-nums">{likeCount}</span>
              </button>
              <button
                onClick={() => setReplyOpen(v => !v)}
                className={`flex items-center gap-1 text-[11px] transition-all ${
                  replyOpen ? 'text-iris-primary' : 'text-gray-400 hover:text-iris-primary'
                }`}
                title="回复"
              >
                <MessageCircle size={12} />
                回复
              </button>
            </div>
            {isMyComment && currentUserId != null && (
              <button
                onClick={() => {
                  if (confirm('确定要删除这条评论吗？')) {
                    onDelete(comment.comment_id);
                  }
                }}
                className="flex items-center gap-1 text-[11px] text-gray-300 hover:text-red-400 transition-colors"
                title="删除"
              >
                <Trash2 size={11} />
                删除
              </button>
            )}
          </div>

          {/* Reply input */}
          {replyOpen && (
            <div className="mt-2 flex gap-2">
              <div className="flex-1 relative">
                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`回复 ${comment.users?.display_name || ''}...`}
                  rows={2}
                  className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-[13px] resize-none focus:outline-none focus:border-iris-primary/50 focus:ring-1 focus:ring-iris-primary/20 transition-colors bg-white"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      handleReplySubmit();
                    }
                  }}
                  autoFocus
                />
                <div className="flex justify-end mt-1">
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setReplyOpen(false); setReplyText(''); }}
                      className="px-2 py-0.5 text-[10px] text-gray-400 hover:text-gray-600 transition-colors"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleReplySubmit}
                      disabled={!replyText.trim() || submittingReply}
                      className="px-2.5 py-0.5 text-[10px] font-bold bg-iris-dark-brown text-white rounded hover:bg-iris-dark-brown/90 disabled:opacity-30 disabled:cursor-not-allowed transition-opacity flex items-center gap-1"
                    >
                      <Send size={9} />
                      {submittingReply ? '...' : '发送'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Nested replies */}
      {comment.replies && comment.replies.length > 0 && (
        <div className="mt-1">
          {comment.replies.map(reply => (
            <CommentItem
              key={reply.comment_id}
              comment={reply}
              currentUserId={currentUserId}
              onLike={onLike}
              onReply={onReply}
              onDelete={onDelete}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- Comment List ---------- */

export const CommentList: React.FC<CommentListProps> = ({
  comments,
  loading,
  error,
  currentUserId,
  onLike,
  onReply,
  onDelete,
}) => {
  if (loading) {
    return (
      <div className="space-y-2.5 py-3">
        {[1, 2, 3].map(i => (
          <div key={i} className="flex gap-3 animate-pulse">
            <div className="w-8 h-8 rounded-full bg-gray-200 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-20 bg-gray-200 rounded" />
              <div className="h-3 w-full bg-gray-100 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-3 text-center">
        <p className="text-sm text-red-400">{error}</p>
      </div>
    );
  }

  if (comments.length === 0) {
    return (
      <div className="py-3 text-center">
        <p className="text-sm text-gray-400">暂无评论</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h4 className="text-xs font-bold text-iris-dark-brown uppercase tracking-widest">
        COMMENTS ({comments.length})
      </h4>
      <div className="space-y-3">
        {comments.map(c => (
          <CommentItem
            key={c.comment_id}
            comment={c}
            currentUserId={currentUserId}
            onLike={onLike}
            onReply={onReply}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
};

/* ---------- CommentInput (top-level) ---------- */

interface CommentInputProps {
  onSubmit: (content: string) => void | Promise<void>;
  user: User | null;
  displayName?: string;
  avatarUrl?: string;
  onLoginClick: () => void;
}

export const CommentInput: React.FC<CommentInputProps> = ({
  onSubmit,
  user,
  displayName,
  avatarUrl,
  onLoginClick,
}) => {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
      setText('');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="flex gap-2.5 mt-3">
        <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
          <LogIn size={13} className="text-gray-400" />
        </div>
        <button
          onClick={onLoginClick}
          className="flex-1 border border-dashed border-gray-300 rounded-lg px-3 py-2 text-xs text-gray-400 hover:text-iris-primary hover:border-iris-primary/30 hover:bg-iris-primary/5 transition-colors cursor-pointer text-left"
        >
          登录后参与讨论
        </button>
      </div>
    );
  }

  const initial = (displayName || user.email || 'U')[0].toUpperCase();

  return (
    <div className="flex gap-2.5 mt-3">
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt=""
          className="w-7 h-7 rounded-full object-cover shrink-0 border border-gray-200"
        />
      ) : (
        <div className="w-7 h-7 rounded-full bg-iris-primary/15 flex items-center justify-center shrink-0 text-[11px] font-bold text-iris-primary">
          {initial}
        </div>
      )}
      <div className="flex-1 relative">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="写下你的想法..."
          rows={2}
          className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-[13px] resize-none focus:outline-none focus:border-iris-primary/50 focus:ring-1 focus:ring-iris-primary/20 transition-colors bg-white"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              handleSubmit();
            }
          }}
        />
        <div className="flex justify-between items-center mt-1.5">
          <span className="text-[10px] text-gray-400">
            以 {(displayName || user.email)?.replace(/@.*/, '')} 的身份发送
          </span>
          <button
            onClick={handleSubmit}
            disabled={!text.trim() || submitting}
            className="px-3 py-1 text-[11px] font-bold tracking-wider uppercase bg-iris-dark-brown text-white rounded hover:bg-iris-dark-brown/90 disabled:opacity-30 disabled:cursor-not-allowed transition-opacity flex items-center gap-1"
          >
            <Send size={11} />
            {submitting ? '...' : 'SEND'}
          </button>
        </div>
      </div>
    </div>
  );
};
