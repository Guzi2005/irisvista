import React from 'react';
import type { CropRect } from '@/src/types';

interface CropOverlayProps {
  crop: CropRect;          // 裁切区域百分比坐标
  highlight?: boolean;     // 是否高亮
  showGuideLines?: boolean; // 是否显示引导线（详情页）
  className?: string;
}

/**
 * CropOverlay — 在原图上叠加半透明白色裁切框
 * 默认极淡 (opacity-15)，hover 时高亮 (opacity-80)
 * 用于色卡卡片和详情页
 */
export const CropOverlay: React.FC<CropOverlayProps> = ({
  crop,
  highlight = false,
  showGuideLines = false,
  className = '',
}) => {
  if (!crop || crop.w <= 0 || crop.h <= 0) return null;

  return (
    <div
      className={`absolute inset-0 pointer-events-none ${className}`}
      style={{ zIndex: 5 }}
    >
      {/* 裁切框本体 — 半透明白色边框 */}
      <div
        className="absolute border transition-all duration-300 ease-out"
        style={{
          left: `${crop.x}%`,
          top: `${crop.y}%`,
          width: `${crop.w}%`,
          height: `${crop.h}%`,
          borderColor: highlight
            ? 'rgba(255,255,255,0.85)'
            : 'rgba(255,255,255,0.15)',
          borderWidth: '1px',
          boxShadow: highlight
            ? '0 0 0 1px rgba(255,255,255,0.12), 0 0 12px rgba(255,255,255,0.08)'
            : 'none',
        }}
      >
        {/* 四角小标记 — hover 时显示 */}
        {highlight && (
          <>
            {/* 左上 */}
            <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-white/90" />
            {/* 右上 */}
            <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-white/90" />
            {/* 左下 */}
            <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-white/90" />
            {/* 右下 */}
            <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-white/90" />
          </>
        )}

        {/* 四角小标记 — 常态极淡 */}
        {!highlight && (
          <>
            <div className="absolute -top-px -left-px w-1.5 h-1.5 border-t border-l border-white/20" />
            <div className="absolute -top-px -right-px w-1.5 h-1.5 border-t border-r border-white/20" />
            <div className="absolute -bottom-px -left-px w-1.5 h-1.5 border-b border-l border-white/20" />
            <div className="absolute -bottom-px -right-px w-1.5 h-1.5 border-b border-r border-white/20" />
          </>
        )}
      </div>

      {/* 引导线 — 从裁切框右边缘延伸，表示与色卡的关系 */}
      {showGuideLines && (
        <div
          className="absolute transition-opacity duration-300 ease-out"
          style={{
            left: `${crop.x + crop.w}%`,
            top: `${crop.y}%`,
            width: `calc(100% - ${crop.x + crop.w}%)`,
            height: `${crop.h}%`,
            opacity: highlight ? 0.7 : 0.1,
          }}
        >
          {/* 三条水平引导线：顶部、中部、底部 */}
          <div
            className="absolute left-0 right-0 border-t border-dashed"
            style={{ top: 0, borderColor: 'rgba(255,255,255,0.8)', borderWidth: '0.5px' }}
          />
          <div
            className="absolute left-0 right-0 border-t border-dashed"
            style={{ top: '50%', borderColor: 'rgba(255,255,255,0.8)', borderWidth: '0.5px' }}
          />
          <div
            className="absolute left-0 right-0 border-t border-dashed"
            style={{ bottom: 0, borderColor: 'rgba(255,255,255,0.8)', borderWidth: '0.5px' }}
          />
        </div>
      )}
    </div>
  );
};
