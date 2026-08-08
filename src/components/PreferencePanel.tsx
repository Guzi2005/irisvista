import React from 'react';
import { X, Palette } from 'lucide-react';
import { useColorMode } from '../contexts/ColorModeContext';
import type { ColorMode } from '../utils/colorUtils';
// import { rgbToHex, rgbToCmyk } from '../utils/colorUtils';

const MODES: { key: ColorMode; label: string; desc: string }[] = [
  { key: 'hex',  label: 'HEX',  desc: '十六进制色码，网页通用格式' },
  { key: 'rgb',  label: 'RGB',  desc: '红绿蓝三通道，0-255 数值' },
  { key: 'cmyk', label: 'CMYK', desc: '印刷四分色，0-100 百分比' },
];

// 每个格式对应的原色（纯色块展示）
const MODE_PRIMARIES: Record<ColorMode, string[]> = {
  hex:   ['#FF0000', '#00FF00', '#0000FF'],
  rgb:   ['rgb(255,0,0)', 'rgb(0,255,0)', 'rgb(0,0,255)'],
  cmyk:  ['rgb(0,174,239)', 'rgb(236,0,140)', 'rgb(255,242,0)', 'rgb(30,30,30)'],
};

interface PreferencePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PreferencePanel: React.FC<PreferencePanelProps> = ({ isOpen, onClose }) => {
  const { mode, setMode } = useColorMode();

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-[200] bg-iris-dark-brown/50 backdrop-blur-sm" onClick={onClose} />
      {/* Panel — warm IrisVista style */}
      <div
        className="fixed right-0 top-0 bottom-0 z-[210] w-[400px] max-w-[92vw] flex flex-col animate-slide-in-right"
        style={{
          background: '#FDFBF7',
          borderLeft: '1px solid rgba(197,183,137,0.25)',
          boxShadow: '-8px 0 32px rgba(54,39,29,0.18)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 shrink-0"
          style={{ borderBottom: '1px solid rgba(197,183,137,0.2)' }}
        >
          <div className="flex items-center gap-2.5">
            <Palette size={18} style={{ color: 'var(--color-iris-primary)' }} />
            <h2
              className="text-sm font-bold tracking-wide"
              style={{ color: '#36271D', fontFamily: "'Noto Serif SC', serif" }}
            >
              偏好设置
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md transition-colors"
            style={{ color: '#36271D66' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#36271D'; e.currentTarget.style.background = 'rgba(197,183,137,0.15)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = '#36271D66'; e.currentTarget.style.background = 'transparent'; }}
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Color Mode */}
          <section>
            <h3
              className="text-xs font-semibold uppercase tracking-wider mb-3"
              style={{ color: '#7a7568', letterSpacing: '0.08em' }}
            >
              色码显示格式
            </h3>
            <p
              className="text-[11px] mb-5 leading-relaxed"
              style={{ color: '#7a7568bb' }}
            >
              选择全局色码的默认显示格式。所有页面复制颜色、悬浮提示中的色码都将使用此格式。
            </p>
            <div className="space-y-2.5">
              {MODES.map(m => {
                const isActive = mode === m.key;
                return (
                  <button
                    key={m.key}
                    onClick={() => setMode(m.key)}
                    className="w-full text-left p-4 rounded-lg border transition-all overflow-hidden"
                    style={{
                      borderColor: isActive ? 'var(--color-iris-primary)' : 'rgba(197,183,137,0.2)',
                      background: isActive ? 'rgba(64,140,145,0.04)' : 'rgba(249,246,240,0.6)',
                    }}
                    onMouseEnter={e => {
                      if (!isActive) {
                        e.currentTarget.style.borderColor = 'rgba(197,183,137,0.35)';
                        e.currentTarget.style.background = 'rgba(249,246,240,0.9)';
                      }
                    }}
                    onMouseLeave={e => {
                      if (!isActive) {
                        e.currentTarget.style.borderColor = 'rgba(197,183,137,0.2)';
                        e.currentTarget.style.background = 'rgba(249,246,240,0.6)';
                      }
                    }}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className="text-sm font-semibold"
                        style={{
                          color: isActive ? 'var(--color-iris-primary)' : '#36271D',
                        }}
                      >
                        {m.label}
                      </span>
                      {isActive && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded font-medium"
                          style={{
                            background: 'rgba(64,140,145,0.12)',
                            color: 'var(--color-iris-primary)',
                          }}
                        >
                          当前
                        </span>
                      )}
                    </div>
                    <p
                      className="text-[11px] mb-2.5"
                      style={{ color: '#7a7568' }}
                    >
                      {m.desc}
                    </p>
                    {/* 原色块展示 */}
                    <div className="flex gap-1.5">
                      {MODE_PRIMARIES[m.key].map((color, i) => (
                        <div
                          key={i}
                          className="h-6 flex-1 rounded-sm"
                          style={{ background: color }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </>
  );
};
