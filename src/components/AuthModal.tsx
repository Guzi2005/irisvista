import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useIsMobile } from '../lib/useIsMobile';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function authErrorZh(message: string) {
  const m = (message || '').toLowerCase();
  if (m.includes('invalid login') || m.includes('invalid credentials')) return '邮箱或密码错误';
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('user already')) return '该邮箱已注册，请直接登录';
  if (m.includes('password') && (m.includes('at least') || m.includes('6'))) return '密码至少 6 位';
  if (m.includes('email not confirmed') || m.includes('not confirmed')) return '邮箱尚未确认。展览期间可直接用游客模式体验上传与虹织';
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('fetch')) return '网络失败，请稍后重试';
  if (m.includes('rate limit') || m.includes('too many')) return '尝试过于频繁，请稍后再试';
  if (m.includes('invalid email')) return '邮箱格式不正确';
  return message || '登录失败，请稍后重试';
}

export const AuthModal = ({ isOpen, onClose }: AuthModalProps) => {
  const isMobile = useIsMobile();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [hint, setHint] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setHint('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        onClose();
        return;
      }

      const { error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { display_name: email.split('@')[0] },
        },
      });
      if (signUpError) throw signUpError;

      const { error: immediateErr } = await supabase.auth.signInWithPassword({ email, password });
      if (!immediateErr) {
        onClose();
        return;
      }
      setHint('注册已提交。若站点仍要求邮件确认，展览期间请用游客模式继续体验。');
    } catch (err: any) {
      setError(authErrorZh(err?.message || ''));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className={`fixed inset-0 z-[1000] flex justify-center ${isMobile ? 'items-end' : 'items-center p-4'}`}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0c0a09]/95 backdrop-blur-xl"
          />

          <motion.div
            initial={isMobile ? { opacity: 0, y: 48 } : { opacity: 0, scale: 0.95, y: 20 }}
            animate={isMobile ? { opacity: 1, y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMobile ? { opacity: 0, y: 48 } : { opacity: 0, scale: 0.95, y: 20 }}
            className={`relative w-full bg-white shadow-2xl z-[1001] ${
              isMobile
                ? 'rounded-t-2xl max-h-[88dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]'
                : 'max-w-md'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {isMobile && <div className="mx-auto mt-3 mb-1 h-1 w-10 rounded-full bg-black/15" />}
            <div className="p-6 md:p-12 relative">
              <button
                onClick={onClose}
                className="absolute top-4 right-4 md:top-6 md:right-6 text-black/20 hover:text-black transition-colors p-2"
                aria-label="关闭"
              >
                <X size={24} />
              </button>

              <div className="text-center mb-6 md:mb-10">
                <h2 className="text-2xl md:text-3xl font-serif font-bold text-iris-dark-brown mb-2">
                  虹·数字档案
                </h2>
                <p className="text-[10px] tracking-[0.3em] text-iris-dark-brown/40 uppercase font-bold">
                  IRIS ARCHIVE
                </p>
              </div>

              <div className="grid grid-cols-2 mb-6 border border-iris-secondary/20">
                {(['login', 'register'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => { setMode(item); setError(''); setHint(''); }}
                    className={`py-2.5 text-[11px] font-bold tracking-widest uppercase ${
                      mode === item ? 'bg-iris-dark-brown text-white' : 'text-iris-dark-brown/50'
                    }`}
                  >
                    {item === 'login' ? '登录' : '注册'}
                  </button>
                ))}
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-100 text-red-600 text-xs font-medium leading-relaxed">
                  {error}
                </div>
              )}
              {hint && (
                <div className="mb-4 p-3 bg-amber-50 border border-amber-100 text-amber-800 text-xs leading-relaxed">
                  {hint}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4 md:space-y-6">
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-iris-dark-brown/30" size={18} />
                  <input
                    type="email"
                    placeholder="电子邮箱"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="w-full pl-12 pr-4 py-3.5 md:py-4 bg-iris-secondary/5 border border-iris-secondary/10 text-sm focus:outline-none focus:border-iris-primary/40"
                  />
                </div>

                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-iris-dark-brown/30" size={18} />
                  <input
                    type="password"
                    placeholder={mode === 'register' ? '密码（至少 6 位）' : '密码'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className="w-full pl-12 pr-4 py-3.5 md:py-4 bg-iris-secondary/5 border border-iris-secondary/10 text-sm focus:outline-none focus:border-iris-primary/40"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 bg-iris-dark-brown text-white text-[11px] font-bold tracking-[0.3em] uppercase hover:bg-iris-gold hover:text-iris-dark-brown transition-all duration-500 disabled:opacity-50"
                >
                  {loading ? '处理中...' : mode === 'login' ? '登录' : '注册并进入'}
                </button>
              </form>

              <p className="mt-6 text-center text-[11px] text-iris-dark-brown/50 leading-relaxed">
                不登录也可以游客体验虹织与上传（仅本机，刷新即消失）。
                微信登录暂未开放。
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-3 w-full py-3 text-[11px] font-bold tracking-widest uppercase text-iris-primary border border-iris-primary/30"
              >
                继续游客体验
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
