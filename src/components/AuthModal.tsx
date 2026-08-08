import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, User, X, MessageCircle, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal = ({ isOpen, onClose }: AuthModalProps) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Unified login: Try signing in first
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        // If sign in fails, check if we should try signing up
        // Note: Supabase doesn't give a clear "user not found" for security,
        // but we can try to sign up if the error suggests it's not a password mismatch.
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            redirectTo: window.location.origin,
            data: {
              display_name: email.split('@')[0],
            },
          },
        });

        if (signUpError) {
          throw signUpError;
        } else {
          // Signup successful - might need email confirmation depending on settings
          onClose();
        }
      } else {
        onClose();
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleWeChatLogin = () => {
    alert('微信一键登录功能（WeChat Login）正在接入中...\nWeChat login is coming soon.');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0c0a09]/95 backdrop-blur-xl"
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-md bg-white shadow-2xl z-[1001]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-8 md:p-12 relative">
              <button 
                onClick={onClose}
                className="absolute top-6 right-6 text-black/10 hover:text-black transition-colors p-2"
              >
                <X size={24} />
              </button>

              <div className="text-center mb-10">
                <h2 className="text-3xl font-serif font-bold text-iris-dark-brown mb-2">
                  虹·数字档案
                </h2>
                <p className="text-[10px] tracking-[0.3em] text-iris-dark-brown/40 uppercase font-bold">
                  IRIS ARCHIVE AUTHENTICATION
                </p>
                <p className="text-[10px] text-iris-primary font-bold mt-2 bg-iris-primary/5 py-1 inline-block px-4">
                  登录与注册一体化 / UNIFIED LOGIN
                </p>
              </div>

              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 text-[10px] font-bold leading-relaxed uppercase">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-iris-dark-brown/30" size={18} />
                  <input
                    type="email"
                    placeholder="电子邮箱 (EMAIL)"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full pl-12 pr-4 py-4 bg-iris-secondary/5 border border-iris-secondary/10 straight-border text-sm focus:outline-none focus:border-iris-primary/40 transition-colors"
                  />
                </div>

                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-iris-dark-brown/30" size={18} />
                  <input
                    type="password"
                    placeholder="密码 (PASSWORD)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full pl-12 pr-4 py-4 bg-iris-secondary/5 border border-iris-secondary/10 straight-border text-sm focus:outline-none focus:border-iris-primary/40 transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-5 bg-iris-dark-brown text-white text-[10px] font-bold tracking-[0.4em] uppercase straight-border hover:bg-iris-gold hover:text-iris-dark-brown transition-all duration-500 disabled:opacity-50"
                >
                  {loading ? '处理中...' : '继续探索 CONTINUE'}
                </button>
              </form>

              <div className="mt-8 flex items-center gap-4">
                <div className="h-[1px] flex-grow bg-iris-dark-brown/10" />
                <span className="text-[9px] font-bold tracking-widest text-iris-dark-brown/30 uppercase">OR</span>
                <div className="h-[1px] flex-grow bg-iris-dark-brown/10" />
              </div>

              <button
                onClick={handleWeChatLogin}
                className="w-full mt-8 py-5 border border-[#07C160]/20 text-[#07C160] text-[10px] font-bold tracking-[0.4em] uppercase straight-border hover:bg-[#07C160] hover:text-white transition-all duration-500 flex items-center justify-center gap-3"
              >
                <MessageCircle size={18} />
                微信一键登录
              </button>

              <p className="mt-10 text-center text-[9px] tracking-[0.2em] text-iris-dark-brown/40 uppercase font-bold leading-loose">
                * 若邮箱未注册将自动为您创建新档案 <br />
                UNREGISTERED EMAILS WILL BE AUTO-ENROLLED
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
