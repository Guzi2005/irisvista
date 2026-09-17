import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, User, LogOut, ArrowRight, Settings, ChevronDown, ExternalLink, Palette, Bell, CheckCircle, LayoutDashboard, Menu, X } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { AuthModal } from './AuthModal';
import { ProfilePanel } from './UserProfilePanel';
import { PreferencePanel } from './PreferencePanel';
import { useAuth } from '../contexts/AuthContext';
import { supabase, supabaseAdminPatch } from '../lib/supabase';
import type { Notification } from '../types';

export const Navbar = ({ onOpenAuth }: { onOpenAuth: () => void }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [processedIds, setProcessedIds] = useState<Set<number>>(new Set());
  const [notifAvailable, setNotifAvailable] = useState<boolean | null>(null); // null=checking, true=ok, false=table missing
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Check if user has admin role via user_roles + roles table
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!user) { setIsAdmin(false); return; }
    const checkAdmin = async () => {
      try {
        // Step 1: resolve DB user_id by email
        let userRow: { user_id: number } | null = null;
        if (user.email) {
          const { data } = await supabase
            .from("users")
            .select("user_id")
            .eq("email", user.email)
            .maybeSingle();
          userRow = data;
        }
        console.log("[AdminCheck] resolved userRow:", userRow);
        if (!userRow) {
          console.warn("[AdminCheck] no user row found for", user.email, user.id);
          setIsAdmin(false);
          return;
        }
        // Step 2: check roles (regular client works for user_roles RLS)
        const { data: roleData, error: roleErr } = await supabase
          .from("user_roles")
          .select("roles(role_name)")
          .eq("user_id", userRow.user_id);
        console.log("[AdminCheck] roleData:", roleData, "error:", roleErr);
        const hasAdmin = roleData?.some(
          (r: any) => r.roles?.role_name === "admin"
        );
        console.log("[AdminCheck] hasAdmin=", hasAdmin);
        setIsAdmin(!!hasAdmin);
      } catch (err) {
        console.error("[AdminCheck] error:", err);
        setIsAdmin(false);
      }
    };
    checkAdmin();
  }, [user]);



  const handleLogout = async () => {
    setDropdownOpen(false);
    await supabase.auth.signOut();
  };

  // Fetch notifications — graceful fallback if table doesn't exist yet
  useEffect(() => {
    if (!user) { setNotifications([]); setUnreadCount(0); return; }
    if (notifAvailable === false) return; // table confirmed missing, don't poll

    const base = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '') || '';
    const svcKey = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY || '';
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

    const fetchNotifs = async () => {
      try {
        const { data: u } = await supabase.from('users').select('user_id').eq('email', user.email).single();
        if (!u) return;

        const url = `${base}/rest/v1/notifications?select=notification_id,recipient_id,sender_id,type,critique_id,image_id,content_preview,is_read,created_at,sender:sender_id(display_name,avatar_url)&recipient_id=eq.${u.user_id}&order=created_at.desc&limit=20`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${svcKey}`, apikey: anonKey },
        });

        if (res.status === 404) {
          // Table doesn't exist — notifications feature not yet deployed
          setNotifAvailable(false);
          return;
        }
        if (!res.ok) {
          console.warn(`[Notifications] HTTP ${res.status}, will retry next poll`);
          return;
        }

        const data = await res.json();
        setNotifications(data as Notification[]);
        setUnreadCount((data as Notification[]).filter((n: Notification) => !n.is_read).length);
        if (notifAvailable === null) setNotifAvailable(true);
      } catch {
        // network error, will retry next poll
      }
    };
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 30000);
    return () => clearInterval(interval);
  }, [user, notifAvailable]);

  // Mark all as read
  const markAllRead = async () => {
    if (!user || notifications.length === 0 || notifAvailable === false) return;
    try {
      const { data: u } = await supabase.from('users').select('user_id').eq('email', user.email).single();
      if (!u) return;
      await supabaseAdminPatch('notifications', { column: 'recipient_id', value: u.user_id }, { is_read: true });
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // silent — will retry on next poll
    }
  };

  const markProcessed = (id: number) => {
    setProcessedIds(prev => new Set([...prev, id]));
  };

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    if (dropdownOpen || notifOpen) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [dropdownOpen, notifOpen]);

  // Load processed notification IDs from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem('irisvista_processed_notifs');
      if (raw) setProcessedIds(new Set(JSON.parse(raw)));
    } catch { /* ignore */ }
  }, []);

  // Persist processed IDs
  useEffect(() => {
    if (processedIds.size > 0) {
      localStorage.setItem('irisvista_processed_notifs', JSON.stringify([...processedIds]));
    }
  }, [processedIds]);

  const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'User';
  const avatarUrl = user?.user_metadata?.avatar_url || null;

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-[100] bg-iris-dark-brown/95 backdrop-blur-lg border-b border-white/5 h-16 px-4 md:px-12 flex items-center justify-between">
        {/* Brand Identity Area */}
        <div
          onClick={() => { navigate('/'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
          className="flex items-center gap-5 group cursor-pointer h-full shrink-0"
        >
          <div className="relative flex items-center justify-center">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="relative z-10 text-iris-primary group-hover:rotate-90 transition-transform duration-700">
              <path d="M12 2L13.5 9.5L21 12L13.5 14.5L12 22L10.5 14.5L3 12L10.5 9.5L12 2Z" fill="currentColor"/>
            </svg>
            <div className="absolute inset-0 bg-iris-primary/20 blur-md rounded-full scale-150" />
          </div>
          
          <div className="flex flex-col border-l border-white/10 pl-3 md:pl-5">
            <h1 className="text-lg md:text-xl font-bold tracking-tighter text-white font-mono leading-none h-[13px]">
              云上虹
            </h1>
            <p className="text-[12px] font-calistoga tracking-[0.05em] text-tibetan-rainbow uppercase font-bold mt-1.5 whitespace-nowrap">
              IrisVista Archives
            </p>
          </div>
        </div>
        
        {/* Navigation Tabs */}
        <div className="hidden md:flex flex-1 items-center h-full max-w-4xl px-8 mx-auto">
          <NavLink href="#archive" color="bg-iris-brand">ARCHIVE</NavLink>
          <NavLink href="#palette" color="bg-iris-brand-blue">PALETTE</NavLink>
          <NavLink href="#subject" color="bg-iris-primary">SUBJECT</NavLink>
          <NavLink href="#map" color="bg-iris-gold">REGIONS</NavLink>
          <NavLink href="#crafts" color="bg-iris-terra">CRAFTS</NavLink>
          <NavLink to="/color-spectrum" color="bg-rose-500" navigate={navigate}>SPECTRUM</NavLink>
        </div>

        {/* Action Utilities */}
        <div className="flex items-center gap-1 md:gap-4 shrink-0">
          <div className="group relative hidden md:flex items-center">
            <input 
              type="text" 
              placeholder="探寻色彩..." 
              className="w-0 group-hover:w-40 focus:w-40 transition-all duration-500 bg-white/5 border-b border-white/20 outline-none px-0 group-hover:px-4 focus:px-4 text-[10px] tracking-widest text-white h-8 font-sans"
            />
            <button className="p-2 text-white/50 hover:text-white transition-all hover:scale-110">
              <Search size={18} strokeWidth={2.5} />
            </button>
          </div>

          {/* Notification bell — only if table is deployed */}
          {user && notifAvailable !== false && (
            <div ref={notifRef} className="relative">
              <button
                onClick={() => { setNotifOpen(v => !v); if (!notifOpen && unreadCount > 0) markAllRead(); }}
                className="p-2 text-white/50 hover:text-white transition-all hover:scale-110 relative"
              >
                <Bell size={18} strokeWidth={2.5} />
                {(unreadCount > 0 || notifications.length > 0) && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 bg-red-500 rounded-full flex items-center justify-center text-[9px] font-bold text-white px-1">
                    {unreadCount > 9 ? '9+' : unreadCount > 0 ? unreadCount : notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute top-full mt-2 w-80 max-w-[calc(100vw-3rem)] bg-[#1a1c24] border border-white/10 rounded-md shadow-2xl z-[200] overflow-hidden -translate-x-[calc(100%-2.25rem)]">
                  <div className="px-4 py-3 border-b border-white/5 flex justify-between items-center">
                    <p className="text-xs text-white/90 font-medium">通知</p>
                    {unreadCount > 0 && (
                      <button onClick={markAllRead} className="text-[10px] text-iris-primary hover:text-iris-primary/80 transition-colors">
                        全部已读
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-[11px] text-white/30">暂无通知</p>
                    ) : (
                      notifications.map(n => {
                        const isProcessed = processedIds.has(n.notification_id);
                        const isRead = n.is_read;
                        const isDim = isProcessed || isRead;
                        return (
                          <div
                            key={n.notification_id}
                            onClick={() => { if (!isProcessed) markProcessed(n.notification_id); }}
                            className={`px-4 py-2.5 border-b border-white/5 hover:bg-white/5 transition-colors cursor-pointer ${!isRead ? 'bg-white/[0.03]' : ''}`}
                          >
                            <div className="flex items-start gap-2">
                              <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${!isRead ? 'bg-iris-primary' : 'bg-white/15'}`} />
                              <div className="flex-1 min-w-0">
                                <p className={`text-[11px] leading-relaxed ${isProcessed ? 'text-white/30 line-through' : isDim ? 'text-white/40' : 'text-white/80'}`}>
                                  {n.type === 'like' && (
                                    <><span className={isDim ? '' : 'text-iris-primary font-medium'}>{n.sender?.display_name || '某人'}</span> 赞了你的评论</>
                                  )}
                                  {n.type === 'reply' && (
                                    <><span className={isDim ? '' : 'text-iris-primary font-medium'}>{n.sender?.display_name || '某人'}</span> 回复了你</>
                                  )}
                                  {n.type === 'system' && '系统通知'}
                                </p>
                                {n.content_preview && (
                                  <p className={`text-[10px] mt-0.5 truncate ${isDim ? 'text-white/15' : 'text-white/30'}`}>"{n.content_preview}"</p>
                                )}
                              </div>
                              {isProcessed && (
                                <CheckCircle size={12} className="text-white/20 shrink-0 mt-0.5" />
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {user ? (
            <div ref={dropdownRef} className="relative">
              <button
                onClick={() => setDropdownOpen(v => !v)}
                className="flex items-center gap-3 pl-4 border-l border-white/10 h-10 group"
              >
                <div className="hidden sm:flex flex-col items-end -space-y-0.5">
                  <span className="text-[10px] font-bold tracking-widest text-white transition-colors uppercase truncate max-w-[100px] flex items-center gap-1">
                    {displayName}
                    <ChevronDown size={10} className={cn("transition-transform", dropdownOpen && "rotate-180")} />
                  </span>
                  <span className="text-[8px] font-medium text-white/20 uppercase tracking-tighter">已授权访问</span>
                </div>
                <div className="w-8 h-8 rounded-none border border-white/10 flex items-center justify-center group-hover:border-iris-primary transition-colors bg-white/5 overflow-hidden relative">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={displayName} className="w-full h-full object-cover" />
                  ) : (
                    <User size={13} className="text-white/50 group-hover:text-white transition-colors" />
                  )}
                  <div className="absolute bottom-0 left-0 w-full h-[1px] bg-iris-primary scale-x-0 group-hover:scale-x-100 transition-transform origin-left" />
                </div>
              </button>

              {/* Dropdown menu */}
              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-[#1a1c24] border border-white/10 rounded-md shadow-2xl z-[200] overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/5">
                    <p className="text-xs text-white/90 font-medium truncate">{user.email}</p>
                    <p className="text-[10px] text-white/30 mt-0.5">{displayName}</p>
                  </div>
                  
                  <button
                    onClick={() => { setDropdownOpen(false); setProfileOpen(true); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-white/70 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <Settings size={14} />
                    个人信息设置
                  </button>

                  <button
                    onClick={() => { setDropdownOpen(false); setPrefsOpen(true); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-white/70 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <Palette size={14} />
                    偏好设置
                  </button>

                  {isAdmin && (
                    <button
                      onClick={async () => {
                        setDropdownOpen(false);
                        const { data: { session } } = await supabase.auth.getSession();
                        if (session?.access_token) {
                          localStorage.setItem('sb_token', session.access_token);
                        }
                        window.location.href = '/admin.html';
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-cyan-400/80 hover:text-cyan-400 hover:bg-white/5 transition-colors"
                    >
                      <LayoutDashboard size={14} />
                      进入后台
                    </button>
                  )}

                  <div className="border-t border-white/5">
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-red-400/70 hover:text-red-400 hover:bg-white/5 transition-colors"
                    >
                      <LogOut size={14} />
                      退出登录
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 pl-3 md:pl-4 border-l border-white/10 h-10">
              <span className="hidden sm:block text-[9px] tracking-widest text-iris-gold/80 uppercase">游客</span>
              <button 
                onClick={onOpenAuth}
                aria-label="登录"
                className="group relative flex items-center gap-2 md:gap-3 h-10"
              >
                <div className="hidden sm:flex flex-col items-end -space-y-0.5">
                  <span className="text-[10px] font-bold text-white transition-all flex items-center gap-1">
                    登录 <ArrowRight size={10} className="group-hover:translate-x-1 transition-transform" />
                  </span>
                </div>
                <div className="w-8 h-8 rounded-none border border-white/10 flex items-center justify-center group-hover:border-iris-primary transition-colors bg-white/5 overflow-hidden relative">
                   <User size={13} className="text-white/50 group-hover:text-white transition-colors" />
                   <div className="absolute bottom-0 left-0 w-full h-[1px] bg-iris-primary scale-x-0 group-hover:scale-x-100 transition-transform origin-left" />
                </div>
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
            onClick={() => setMenuOpen(v => !v)}
            className="md:hidden p-2 text-white/80 hover:text-white"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-[99] md:hidden bg-iris-dark-brown pt-16 overflow-y-auto">
          <div className="flex flex-col px-6 py-6 gap-1">
            {[
              { href: '/#archive', label: '摄影档案 ARCHIVE' },
              { href: '/#palette', label: '色卡 PALETTE' },
              { href: '/#subject', label: '服饰主题 SUBJECT' },
              { href: '/#map', label: '文化地图 REGIONS' },
              { href: '/#crafts', label: '染料图谱 CRAFTS' },
              { href: '/color-spectrum', label: '国色光谱 SPECTRUM' },
            ].map(item => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  if (item.href.startsWith('/color-spectrum')) {
                    e.preventDefault();
                    setMenuOpen(false);
                    navigate('/color-spectrum');
                    return;
                  }
                  setMenuOpen(false);
                }}
                className="py-3 border-b border-white/10 text-white/80 text-sm tracking-[0.2em] uppercase"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      )}

      <ProfilePanel
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        isAdmin={isAdmin}
      />
      <PreferencePanel
        isOpen={prefsOpen}
        onClose={() => setPrefsOpen(false)}
      />
    </>
  );
};

const NavLink = ({ href, to, navigate, children, color }: { href?: string; to?: string; navigate?: Function; children: React.ReactNode; color: string }) => {
  const isHash = !!href?.startsWith('#');
  
  const handleClick = (e: React.MouseEvent) => {
    if (to && navigate) {
      e.preventDefault();
      navigate(to);
    }
  };

  return (
    <a 
      href={to || href || '#'}
      onClick={handleClick}
      className={cn(
        "flex-1 h-full flex items-center justify-center text-[10px] font-bold tracking-[0.25em] text-white/60 hover:text-white transition-all uppercase relative group font-sans overflow-hidden px-4"
      )}
    >
      <span className="relative z-10">{children}</span>
      <div className={cn(
        "absolute inset-0 opacity-0 group-hover:opacity-100 transition-all duration-500 translate-y-full group-hover:translate-y-0",
        color
      )} />
      <div className={cn(
        "absolute bottom-0 left-0 w-full h-[4px] opacity-100 z-25",
        color
      )} />
    </a>
  );
};
