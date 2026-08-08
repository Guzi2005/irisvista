import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Copy, Check } from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab: 'css' | 'tailwind' | 'json';
  getExportCodeText: () => string;
  exportFormat: 'css' | 'tailwind' | 'json';
  onFormatChange: (fmt: 'css' | 'tailwind' | 'json') => void;
}

const TABS = [
  { key: 'css' as const, label: 'CSS' },
  { key: 'tailwind' as const, label: 'TAILWIND' },
  { key: 'json' as const, label: 'JSON' },
] as const;

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  initialTab,
  getExportCodeText,
  exportFormat,
  onFormatChange,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      onFormatChange(initialTab);
      setCopied(false);
    }
  }, [isOpen, initialTab]);

  const handleCopy = () => {
    navigator.clipboard.writeText(getExportCodeText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-6"
          onClick={onClose}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/50" />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[600px] bg-white border border-stone-200 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100">
              <div>
                <span className="text-[10px] font-mono text-emerald-700 font-bold tracking-widest uppercase block mb-0.5">EXPORT</span>
                <h3 className="text-base font-serif font-bold text-iris-dark-brown">色卡配方导出</h3>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Tab bar */}
            <div className="flex border-b border-stone-100 bg-stone-50/50">
              {TABS.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => onFormatChange(key)}
                  className={`px-5 py-2.5 text-[10px] font-bold tracking-widest uppercase transition-all border-b-2 ${
                    exportFormat === key
                      ? 'border-emerald-600 text-emerald-700 bg-white'
                      : 'border-transparent text-stone-400 hover:text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Code block */}
            <div className="p-5">
              <div className="relative rounded-none overflow-hidden border border-stone-200">
                {/* Code header bar */}
                <div className="flex items-center justify-between px-4 py-2 bg-stone-900 border-b border-stone-700">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
                  </div>
                  <span className="text-[9px] font-mono text-stone-400 tracking-wider">
                    {exportFormat === 'css' ? 'palette.css' : exportFormat === 'tailwind' ? 'tailwind.config.js' : 'palette.json'}
                  </span>
                  <button
                    onClick={handleCopy}
                    className="flex items-center gap-1 px-2 py-1 bg-white/10 hover:bg-white/20 text-white text-[9px] font-bold uppercase tracking-wider transition-colors"
                  >
                    {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                </div>

                {/* Code content */}
                <pre className="p-4 bg-stone-900 text-[#dcdccc] text-xs font-mono overflow-x-auto max-h-[380px] overflow-y-auto leading-relaxed">
                  {getExportCodeText()}
                </pre>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-5 py-3 border-t border-stone-100 bg-stone-50/50">
              <span className="text-[9px] text-stone-400 tracking-wider">
                IRISLOOM · 色彩配方 · {new Date().toLocaleDateString('zh-CN')}
              </span>
              <button
                onClick={handleCopy}
                className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold tracking-wider uppercase transition-colors flex items-center gap-1.5"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? '已复制' : '复制配方'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
