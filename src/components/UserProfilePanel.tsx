import React, { useState, useEffect, useRef } from 'react';
import { X, Save, CheckCircle, Plus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, supabaseAdminPatch } from '../lib/supabase';
import { cn } from '../lib/utils';

// ── University data ──────────────────────────────────────────────

const UNIVERSITY_MAP: Record<string, string> = {
  'WHU': '武汉大学', 'PKU': '北京大学', 'THU': '清华大学',
  'Fudan': '复旦大学', 'SJU': '上海交通大学', 'ZJU': '浙江大学',
  'NNU': '南京大学', 'USTC': '中国科学技术大学', 'HUST': '华中科技大学',
  'SYSU': '中山大学', 'RUC': '中国人民大学', 'BNU': '北京师范大学',
  'WHUT': '武汉理工大学', 'CCNU': '华中师范大学', 'CUG': '中国地质大学(武汉)',
  'WHAP': '武汉纺织大学', 'SCU': '四川大学', 'CSU': '中南大学',
  'SEU': '东南大学', 'TJU': '同济大学', 'XJTU': '西安交通大学',
  'HKU': '香港大学', 'CUHK': '香港中文大学', 'NTHU': '国立清华大学',
  'NTU': '国立台湾大学', 'MUC': '中央民族大学', 'MINZU': '中央民族大学',
  'CUN': '中央民族大学', 'SWUN': '西南民族大学', 'UN': '民族大学',
  'NWU': '西北大学', 'NEU': '东北大学', 'DLUT': '大连理工大学',
  'HIT': '哈尔滨工业大学', 'BIT': '北京理工大学', 'NUDT': '国防科技大学',
  'BUAA': '北京航空航天大学', 'CQU': '重庆大学', 'LZU': '兰州大学',
  'JLU': '吉林大学', 'SDU': '山东大学', 'XMU': '厦门大学',
  'ECNU': '华东师范大学', 'NJAU': '南京农业大学', 'CAU': '中国农业大学',
};

function resolveUniversity(input: string): string {
  const trimmed = input.trim().toUpperCase();
  if (!trimmed) return '';
  if (UNIVERSITY_MAP[trimmed]) return UNIVERSITY_MAP[trimmed];
  for (const [abbr, full] of Object.entries(UNIVERSITY_MAP)) {
    if (abbr.toUpperCase().startsWith(trimmed) || full.includes(input.trim())) return full;
  }
  return input.trim();
}

function getSuggestions(input: string): string[] {
  if (!input.trim()) return [];
  const trimmed = input.trim().toUpperCase();
  const results: string[] = [];
  for (const [abbr, full] of Object.entries(UNIVERSITY_MAP)) {
    if (abbr.toUpperCase().startsWith(trimmed) || full.includes(input.trim())) {
      results.push(`${abbr} - ${full}`);
      if (results.length >= 5) break;
    }
  }
  return results;
}

// ── Role definitions ─────────────────────────────────────────────

const ROLES = [
  { value: 'player' as const, label: '玩家', desc: '认证为Weave&Wander玩家', color: '#4A90D9' },
  { value: 'tailor' as const, label: '裁缝', desc: '具备民族服饰裁剪、缝制或织造经验的社区成员', color: '#A9803D' },
  { value: 'expert' as const, label: '领域专家', desc: '负责的社区评审', color: '#408C91' },
  { value: 'admin' as const, label: '平台管理员', desc: '审核数据，维护系统', color: '#AD4C4E' },
];

// ── Color tokens ─────────────────────────────────────────────────

const BROWN_HEADER = '#8B6914';
const BROWN_DARK = '#6B5010';

const GREEN_HEADER = '#408C91';
const GREEN_DARK = '#2D6B6E';

// Inject global underline-input styles once
(() => {
  if (typeof document === 'undefined') return;
  if (document.getElementById('iris-underline-input-styles')) return;
  const styleEl = document.createElement('style');
  styleEl.id = 'iris-underline-input-styles';
  var _css = '';
  _css += '.underline-input{width:100%;background:transparent;border:none;';
  _css += 'border-bottom:1.5px solid #d4cfc6;padding:6px 2px 8px;';
  _css += 'font-size:13px;color:#44403c;outline:none;';
  _css += 'transition:border-color .2s ease,box-shadow .2s ease;';
  _css += 'border-radius:0;font-family:inherit;}';
  _css += '.underline-input::placeholder{color:#c4beb4;}';
  _css += '.underline-input:focus{border-bottom-color:#8B6914;box-shadow:0 1px 0 0 #8B6914;}';
  styleEl.textContent = _css;
  document.head.appendChild(styleEl);
})();

/** Pick avatar background from rainbow palette by name initial */
function getAvatarColor(name: string): string {
  const colors = ['#5B4A9C', '#4A90D9', '#408C91', '#8A987F', '#A9803D', '#AD4C4E'];
  const idx = (name?.charCodeAt(0) || 63) % colors.length;
  return colors[idx];
}

// ── Shared modal shell component ─────────────────────────────────

interface ModalShellProps {
  headerTitle: string;
  headerSubtitle: string;
  headerFrom: 'brown' | 'green';
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

function ModalShell({ headerTitle, headerSubtitle, headerFrom, onClose, children, footer }: ModalShellProps) {
  const isBrown = headerFrom === 'brown';
  const bgGrad = isBrown
    ? `linear-gradient(135deg, ${BROWN_HEADER}, ${BROWN_DARK})`
    : `linear-gradient(135deg, ${GREEN_HEADER}, ${GREEN_DARK})`;

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4"
         role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className="relative w-full max-w-lg shadow-2xl overflow-hidden"
        style={{
          background: '#FAF8F5',
          borderRadius: '2px',
          border: `2px solid ${isBrown ? BROWN_HEADER : GREEN_HEADER}`,
        }}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between px-5 py-3" style={{ background: bgGrad }}>
          <div>
            <h2 className="text-white/95 font-serif text-[15px] tracking-wide font-semibold">{headerTitle}</h2>
            <p className="text-[10px] font-bold tracking-widest uppercase mt-0.5 text-white/50">{headerSubtitle}</p>
          </div>
          <button onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-sm bg-white/12 hover:bg-white/22 text-white/60 hover:text-white/90 transition-all duration-200"
            aria-label="关闭">
            <X size={14} strokeWidth={2} />
          </button>
        </div>

        {/* Accent strip */}
        <div className="h-[2px] w-full" style={{ background: isBrown ? BROWN_HEADER : GREEN_HEADER }} />

        {/* Content */}
        <div className="px-6 py-4 space-y-4">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="px-5 py-3 flex items-center justify-between bg-stone-50/70"
               style={{ borderTop: '1px solid ' + (isBrown ? BROWN_HEADER + '18' : GREEN_HEADER + '18') }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  PROFILE PANEL (brown header)
// ════════════════════════════════════════════════════════════════

interface ProfilePanelProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAdmin?: () => void;
  isAdmin: boolean;
}

export const ProfilePanel = ({ isOpen, onClose, onOpenAdmin, isAdmin }: ProfilePanelProps) => {
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);

  // Profile fields
  const [displayName, setDisplayName] = useState('');
  const [universityInput, setUniversityInput] = useState('');
  const [resolvedUniversity, setResolvedUniversity] = useState('');
  const [bio, setBio] = useState('');
  const [redName, setRedName] = useState('');
  const [redId, setRedId] = useState('');

  // Avatar (display only)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  // University dropdown
  const [showSuggestions, setShowSuggestions] = useState(false);
  const uniInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load existing data
  useEffect(() => {
    if (!user) return;
    const meta = user.user_metadata || {};
    setDisplayName(meta.display_name || user.email?.split('@')[0] || '');
    setUniversityInput(meta.university_abbr || '');
    setResolvedUniversity(meta.university || '');
    setBio(meta.bio || '');
    setRedName(meta.red_name || '');
    setRedId(meta.red_id || '');
    setAvatarUrl(meta.avatar_url || null);
  }, [user]);

  const displayAvatar = avatarUrl;

  // Close dropdown on outside click
  useEffect(() => {
    if (!showSuggestions) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setShowSuggestions(false);
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('touchstart', handler);
    return () => { document.removeEventListener('mousedown', handler); document.removeEventListener('touchstart', handler); };
  }, [showSuggestions]);

  // Escape key closes
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  // University dropdown handlers
  const handleUniInputChange = (val: string) => {
    setUniversityInput(val);
    setResolvedUniversity(resolveUniversity(val));
    setShowSuggestions(val.length >= 1 && getSuggestions(val).length > 0);
  };
  const handleSelectSuggestion = (suggestion: string) => {
    const parts = suggestion.split(' - ');
    setUniversityInput(parts[0]);
    setResolvedUniversity(parts[1]);
    setShowSuggestions(false);
    uniInputRef.current?.blur();
  };
  const suggestions = showSuggestions ? getSuggestions(universityInput) : [];

  // Save
  const handleSave = async () => {
    if (!user) return;
    setSaving(true); setSaved(false);
    try {
      const { error } =       await supabase.auth.updateUser({
        data: { display_name: displayName, university_abbr: universityInput, university: resolvedUniversity, bio, avatar_url: avatarUrl, red_name: redName, red_id: redId }
      });
      if (error) throw error;
      const updateData: Record<string, unknown> = {};
      if (displayName) updateData.display_name = displayName;
      if (redName) updateData.red_name = redName;
      if (redId) updateData.red_id = redId;
      if (resolvedUniversity) { updateData.university = resolvedUniversity; updateData.university_abbr = universityInput; }
      if (bio) updateData.bio = bio;
      if (Object.keys(updateData).length > 0) {
        await supabaseAdminPatch('users', { column: 'email', value: user.email! }, updateData);
      }
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (err) { console.error('Failed to save:', err); } finally { setSaving(false); }
  };

  if (!isOpen || !user) return null;

  // Resolve current role label for capsule tag
  const meta = user.user_metadata || {};
  const currentRoleLabel = meta.applied_role ? ROLES.find(r => r.value === meta.applied_role)?.label : null;
  const currentRoleColor = meta.applied_role ? ROLES.find(r => r.value === meta.applied_role)?.color : undefined;

  const footer = (
    <>
      <button onClick={onClose} className="px-4 py-1.5 text-[12px] text-stone-400 hover:text-stone-600 hover:bg-stone-100 rounded-sm transition-all">取消</button>
      <div className="flex items-center gap-2">
        {/* Admin-only backend management button */}
        {isAdmin && onOpenAdmin && (
          <button onClick={() => { onClose(); onOpenAdmin(); }}
            className="px-3 py-1.5 text-[11px] font-medium rounded-sm border transition-all duration-200"
            style={{ color: '#AD4C4E', borderColor: '#AD4C4E40', background: '#AD4C4E08' }}
            onMouseEnter={e => { e.currentTarget.style.background = '#AD4C4E15'; }}
            onMouseLeave={e => { e.currentTarget.style.background = '#AD4C4E08'; }}>
            后台管理
          </button>
        )}
        <button onClick={handleSave} disabled={saving}
          className={cn("flex items-center gap-1.5 px-5 py-1.5 rounded-sm text-[12px] font-semibold tracking-wide transition-all duration-200",
            saved ? "bg-emerald-50 text-emerald-600 border border-emerald-200" : "text-white border-0 active:scale-[0.97]",
            saving && "pointer-events-none opacity-60")}
          style={!saved ? { background: `linear-gradient(135deg, ${BROWN_HEADER}, ${BROWN_DARK})`, boxShadow: `0 2px 8px ${BROWN_HEADER}30` } : undefined}>
          {saving ? (<><div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />保存中...</>) :
           saved ? (<><CheckCircle size={13} />已保存</>) : (<><Save size={13} />保存更改</>)}
        </button>
      </div>
    </>
  );

  return (
    <>
      <ModalShell headerTitle="个人信息" headerSubtitle="Personal Information" headerFrom="brown" onClose={onClose} footer={footer}>

      {/* Avatar row */}
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <div className="w-[56px] h-[56px] rounded-full overflow-hidden"
               style={{ border: `2px solid ${BROWN_HEADER}40`, background: '#E8E4DE' }}>
            {displayAvatar ? (
              <img src={displayAvatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white text-[22px] font-sans font-bold tracking-tight select-none"
                   style={{ background: getAvatarColor(displayName || user.email || '?') }}>
                {(displayName || user.email || '?').charAt(0).toUpperCase()}
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14px] text-stone-800 font-medium truncate">{displayName || '未设置昵称'}</p>
            <p className="text-[11px] text-stone-400 truncate mt-0.5">{user.email}</p>
          </div>
          <div className="shrink-0 flex items-center gap-2">
            {currentRoleLabel && currentRoleColor && (
              <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap"
                    style={{ background: `${currentRoleColor}15`, color: currentRoleColor, border: `1px solid ${currentRoleColor}35` }}>
                {currentRoleLabel}
              </span>
            )}
            <button
              onClick={() => setIdentityOpen(true)}
              className="w-6 h-6 rounded-full flex items-center justify-center border transition-all duration-200 hover:scale-105 active:scale-95"
              style={{ borderColor: `${BROWN_HEADER}40`, color: BROWN_HEADER, background: 'transparent' }}
              title="申报身份"
            >
              <Plus size={14} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </div>

      {/* Form fields */}
      <div className="space-y-3 pt-1">
        <UnderlineField label="用户名">
          <input value={displayName} onChange={e => setDisplayName(e.target.value)} className="underline-input" placeholder="输入你的昵称" />
        </UnderlineField>
        <UnderlineField label="邮箱地址">
          <input value={user.email || ''} readOnly className="underline-input !text-stone-400 !border-stone-200 cursor-not-allowed select-none" />
        </UnderlineField>
        <div className="space-y-1" ref={dropdownRef}>
          <UnderlineLabel>所属高校</UnderlineLabel>
          <div className="relative">
            <input ref={uniInputRef} value={universityInput} onChange={e => handleUniInputChange(e.target.value)}
                   onFocus={() => { if (universityInput.length >= 1 && getSuggestions(universityInput).length > 0) setShowSuggestions(true); }}
                   onKeyDown={e => { if (e.key === 'Escape') setShowSuggestions(false); }} className="underline-input" placeholder="WHU / PKU / MUC ..." />
            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded overflow-hidden shadow-lg border border-stone-200" style={{ background: '#FAF8F5' }}>
                {suggestions.map((s, i) => (
                  <button key={i} type="button" onMouseDown={e => { e.preventDefault(); handleSelectSuggestion(s); }}
                    className="w-full text-left px-3 py-2 text-[12px] text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition-colors duration-150 border-b border-stone-100 last:border-b-0">
                    <span className="text-stone-300 mr-1.5 font-mono text-[11px]">{s.split(' - ')[0]}</span>
                    <span>{s.split(' - ')[1]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <UnderlineField label="小红书账号">
          <div className="flex gap-3">
            <input value={redName} onChange={e => setRedName(e.target.value)} className="underline-input flex-1" placeholder="账号名" />
            <input value={redId} onChange={e => setRedId(e.target.value)} className="underline-input" style={{width:'120px'}} placeholder="ID（可选）" />
          </div>
          {redName && <p className="text-[10px] text-stone-400 pl-0.5 mt-1">显示为：{redName}（{redId || '-'}）</p>}
        </UnderlineField>
        <UnderlineField label="个人简介">
          <input value={bio} onChange={e => setBio(e.target.value)} className="underline-input" placeholder="介绍一下你自己..." />
        </UnderlineField>
      </div>

    </ModalShell>
    {identityOpen && (
      <IdentityPanel
        isOpen={identityOpen}
        onClose={() => setIdentityOpen(false)}
        currentRole={meta.applied_role as string | undefined}
      />
    )}
    </>
  );
};

// ════════════════════════════════════════════════════════════════
//  BACKWARD-COMPAT ALIAS (keeps old imports working)
// ════════════════════════════════════════════════════════════════

/**
 * @deprecated Use `<ProfilePanel>` instead.
 * This renders only the profile panel for backward compatibility.
 */
export const UserProfilePanel = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  return <ProfilePanel isOpen={isOpen} onClose={onClose} isAdmin={false} />;
};

// ── Sub-components ───────────────────────────────────────────────

function UnderlineField({ label, children }: { label: string; children: React.ReactNode }) {
  return (<div className="space-y-1"><UnderlineLabel>{label}</UnderlineLabel>{children}</div>);
}

function UnderlineLabel({ children }: { children: React.ReactNode }) {
  return (<label className="block text-[10px] font-semibold tracking-widest uppercase text-stone-400 font-sans">{children}</label>);
}

// ════════════════════════════════════════════════════════════════
//  IDENTITY APPLICATION PANEL (green header)
// ════════════════════════════════════════════════════════════════

interface IdentityPanelProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole?: string;
}

function IdentityPanel({ isOpen, onClose, currentRole }: IdentityPanelProps) {
  const { user } = useAuth();
  const [selected, setSelected] = useState<string | undefined>(currentRole);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [applications, setApplications] = useState<Array<{
    application_id: number;
    requested_role: string;
    status: string;
    reason: string;
    created_at: string;
  }>>([]);
  const [loadingApps, setLoadingApps] = useState(true);

  // Load existing applications
  useEffect(() => {
    if (!isOpen || !user) return;
    setLoadingApps(true);
    supabase
      .from('identity_applications')
      .select('application_id, requested_role, status, reason, created_at')
      .eq('user_id', user.id) // Actually we need DB user_id, not auth uuid
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          // Try fetching by email lookup
          supabase
            .from('users')
            .select('user_id')
            .eq('email', user.email)
            .single()
            .then(({ data: u }) => {
              if (u) {
                supabase
                  .from('identity_applications')
                  .select('application_id, requested_role, status, reason, created_at')
                  .eq('user_id', u.user_id)
                  .order('created_at', { ascending: false })
                  .then(({ data: d2 }) => {
                    setApplications((d2 || []) as any);
                    setLoadingApps(false);
                  });
              } else {
                setLoadingApps(false);
              }
            });
        } else {
          setApplications((data || []) as any);
          setLoadingApps(false);
        }
      });
  }, [isOpen, user]);

  // Escape key closes
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const handleSubmit = async () => {
    if (!user || !selected) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      // Resolve DB user_id by email
      const { data: u, error: uerr } = await supabase
        .from('users')
        .select('user_id')
        .eq('email', user.email)
        .single();
      if (uerr || !u) {
        setErrorMsg('无法关联用户账号，请联系管理员');
        setSubmitting(false);
        return;
      }

      // Insert into identity_applications
      const { error: ierr } = await supabase
        .from('identity_applications')
        .insert({
          user_id: u.user_id,
          requested_role: selected,
          reason: reason.trim() || null,
          status: 'pending',
        });
      if (ierr) {
        if (ierr.message?.includes('duplicate')) {
          setErrorMsg('该角色的申请已在审核中，请勿重复提交');
        } else {
          setErrorMsg('提交失败: ' + ierr.message);
        }
        setSubmitting(false);
        return;
      }

      // Also update user_metadata for backward compat
      await supabase.auth.updateUser({
        data: { applied_role: selected }
      });

      setDone(true);
      setTimeout(() => { onClose(); setDone(false); setReason(''); }, 1200);
    } catch (err: any) {
      setErrorMsg('提交失败: ' + (err.message || '未知错误'));
    } finally {
      setSubmitting(false);
    }
  };

  const statusLabel: Record<string, { text: string; color: string }> = {
    pending: { text: '审核中', color: '#A9803D' },
    approved: { text: '已通过', color: '#408C91' },
    rejected: { text: '已拒绝', color: '#AD4C4E' },
    objected: { text: '被异议', color: '#AD4C4E' },
  };

  const footer = (
    <>
      <button onClick={onClose} className="px-4 py-1.5 text-[12px] text-stone-400 hover:text-stone-600 hover:bg-stone-100 rounded-sm transition-all">取消</button>
      <button onClick={handleSubmit} disabled={!selected || submitting || done}
        className={cn("px-5 py-1.5 rounded-sm text-[12px] font-semibold tracking-wide transition-all duration-200",
          done ? "bg-emerald-50 text-emerald-600 border border-emerald-200" : "text-white border-0 active:scale-[0.97]",
          (submitting || !selected) && "pointer-events-none opacity-60")}
        style={!done ? { background: `linear-gradient(135deg, ${GREEN_HEADER}, ${GREEN_DARK})`, boxShadow: `0 2px 8px ${GREEN_HEADER}30` } : undefined}>
        {submitting ? '提交中...' : done ? '已提交' : '提交申请'}
      </button>
    </>
  );

  return (
    <ModalShell headerTitle="身份申报" headerSubtitle="Identity Application" headerFrom="green" onClose={onClose} footer={footer}>
      <div className="space-y-4">
        {/* Existing applications */}
        {applications.length > 0 && (
          <div className="space-y-2">
            <p className="text-[10px] font-semibold tracking-widest uppercase text-stone-400">申请记录</p>
            {applications.map(app => {
              const roleInfo = ROLES.find(r => r.value === app.requested_role);
              const st = statusLabel[app.status] || { text: app.status, color: '#888' };
              return (
                <div key={app.application_id} className="flex items-center justify-between px-3 py-2 bg-stone-50 border border-stone-200 rounded-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-medium text-stone-700">{roleInfo?.label || app.requested_role}</span>
                    {app.reason && <span className="text-[10px] text-stone-400 truncate max-w-[120px]">{app.reason}</span>}
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: st.color + '15', color: st.color, border: `1px solid ${st.color}35` }}>
                    {st.text}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[12px] text-stone-500 leading-relaxed">
          选择你希望认证的身份角色，填写申请理由后提交。平台管理员将在 3 个工作日内审核。
        </p>

        {/* Role selector */}
        <div className="space-y-2">
          {ROLES.filter(r => r.value !== 'admin').map(role => (
            <button
              key={role.value}
              onClick={() => setSelected(role.value)}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 rounded-sm border text-left transition-all duration-200",
                selected === role.value
                  ? "text-white border-transparent shadow-md"
                  : "border-stone-200 hover:border-stone-300 hover:bg-stone-50"
              )}
              style={selected === role.value ? {
                background: `linear-gradient(135deg, ${role.color}, ${role.color}dd)`,
              } : undefined}
            >
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium" style={{ color: selected === role.value ? '#fff' : '#44403c' }}>
                  {role.label}
                </p>
                {role.desc && <p className="text-[11px] mt-0.5" style={{ color: selected === role.value ? '#ffffffbb' : '#a8a29e' }}>{role.desc}</p>}
              </div>
              {selected === role.value && (
                <CheckCircle size={16} style={{ color: '#fff' }} />
              )}
            </button>
          ))}
        </div>

        {/* Reason textarea */}
        <div className="space-y-1">
          <UnderlineLabel>申请理由（可选）</UnderlineLabel>
          <textarea
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="请简述你的相关经验或资质..."
            rows={3}
            className="w-full bg-transparent border border-stone-200 rounded-sm p-3 text-[12px] text-stone-700 outline-none focus:border-[#408C91] transition-colors resize-none"
          />
        </div>

        {errorMsg && (
          <p className="text-[11px] text-red-600 bg-red-50 px-3 py-2 rounded-sm border border-red-200">{errorMsg}</p>
        )}
      </div>
    </ModalShell>
  );
}
