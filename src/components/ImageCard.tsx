import React from 'react';
import { cn } from '@/src/lib/utils';

interface CardAction {
  label: string;
  onClick: (e: React.MouseEvent) => void;
  variant?: 'default' | 'danger';
}

interface ImageCardProps {
  image: string;
  title: string;
  author?: string;
  views?: number;
  className?: string;
  overlay?: React.ReactNode;
  cropOverlay?: React.ReactNode;
  hideText?: boolean;
  onClick?: () => void;
  actions?: CardAction[];
  objectFit?: 'cover' | 'contain';
  crop?: { x: number; y: number; w: number; h: number };
}

export const ImageCard: React.FC<ImageCardProps> = ({
  image,
  title,
  author,
  views,
  className,
  overlay,
  cropOverlay,
  hideText,
  onClick,
  actions,
  objectFit = 'cover',
  crop,
}) => {
  // 计算裁切区域 X 轴中点百分比，用于 object-position 使摄影图聚焦于取景中心
  const centerXPct = crop ? crop.x + crop.w / 2 : 50;
  return (
    <div
      className={cn(
        "group relative flex flex-col straight-border bg-white magazine-card-hover",
        onClick && "cursor-pointer",
        className
      )}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter") onClick(); } : undefined}
    >
      <div className="aspect-[4/5] overflow-hidden relative">
        <img
          src={image}
          alt={title}
          className={cn(
            "w-full h-full transition-transform duration-700 group-hover:scale-105",
            objectFit === 'contain' ? 'object-contain' : 'object-cover'
          )}
          style={objectFit === 'contain' && crop ? { objectPosition: `${centerXPct}% 50%` } : undefined}
        />
        <div className="absolute inset-0 bg-iris-dark-brown/0 group-hover:bg-iris-dark-brown/20 transition-colors duration-300" />
        {cropOverlay && cropOverlay}
        {overlay && (
          <div className="absolute top-0 right-0 h-full w-1/3">
            {overlay}
          </div>
        )}
        {/* Hover overlay title (when hideText is true) */}
        {hideText && (
          <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <h3 className="text-white text-sm font-medium leading-tight truncate">{title}</h3>
          </div>
        )}
      </div>
      {!hideText && (
        <div className="p-4 flex flex-col gap-1">
          <h3 className="text-lg font-bold text-iris-dark-brown leading-tight">
            {title}
          </h3>
          <div className="flex items-center justify-between mt-1 text-xs text-iris-brown uppercase tracking-wider font-medium">
            {author && <span>{author}</span>}
            {views !== undefined && <span>{views.toLocaleString()} VIEWS</span>}
          </div>
        </div>
      )}
      {actions && actions.length > 0 && (
        <div className="px-4 pb-4 pt-0 flex items-center gap-2">
          {actions.map((action, idx) => (
            <button
              key={idx}
              onClick={action.onClick}
              className={cn(
                "px-3 py-1.5 text-xs font-medium rounded border transition-colors",
                action.variant === 'danger'
                  ? 'border-red-300 text-red-600 hover:bg-red-50'
                  : 'border-iris-brown/30 text-iris-dark-brown hover:bg-iris-brown/5'
              )}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
