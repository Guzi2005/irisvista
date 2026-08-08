import React, { useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ImageCard } from './ImageCard';
import { StripeVis } from './StripeVis';
import { CropOverlay } from './CropOverlay';
import type { StripeEntry } from '@/src/types';

interface GalleryItem {
  id: number;
  title: string;
  image: string;
  originalImage?: string;
  crop?: { x: number; y: number; w: number; h: number };
  author: string;
  views: number;
  stripes?: StripeEntry[];
}

interface GalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  items: GalleryItem[];
  bgColor?: string;
  type: 'palette' | 'photo';
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  items,
  bgColor = '#F5F2EB',
  type,
}) => {
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Gallery panel */}
      <div
        ref={scrollRef}
        className="relative w-full h-screen overflow-y-auto"
        style={{ backgroundColor: bgColor }}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-8 py-5 border-b border-black/5"
          style={{ backgroundColor: bgColor }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-full border border-iris-dark-brown/20 flex-shrink-0 flex items-center justify-center text-iris-dark-brown/40 hover:text-iris-dark-brown hover:border-iris-dark-brown/40 transition-colors"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h2 className="text-2xl font-serif font-bold text-iris-dark-brown tracking-wide truncate">
                {title}
              </h2>
              <p className="text-xs text-iris-dark-brown/40 tracking-[0.2em] uppercase mt-1">
                {subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Grid */}
        <div className="px-8 py-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5 max-w-7xl mx-auto">
            {items.map((item) => (
              <ImageCard
                key={item.id}
                image={item.image}
                title={item.title}
                author={item.author}
                hideText
                onClick={() => {
                  onClose();
                  navigate(`/image/${item.id}`);
                }}
                overlay={type === 'palette' && item.stripes ? <StripeVis stripes={item.stripes} /> : undefined}
                cropOverlay={item.crop ? <CropOverlay crop={item.crop} highlight={false} /> : undefined}
                objectFit={item.crop ? 'contain' : 'cover'}
                crop={item.crop}
              />
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="text-center py-12 text-iris-dark-brown/30 text-xs tracking-widest">
          — {items.length} 件作品 —
        </div>
      </div>
    </div>
  );
};
