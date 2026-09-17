import React from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface SectionTitleProps {
  title: string;
  subtitle?: string;
  onClick?: () => void;
  className?: string;
}

export const SectionTitle: React.FC<SectionTitleProps> = ({ title, subtitle, onClick, className }) => {
  return (
    <div className={cn("flex items-center justify-between gap-3 mb-8 md:mb-12 border-b border-iris-secondary/20 pb-5 md:pb-6 group", className)}>
      <div className="flex items-center gap-3 md:gap-4 min-w-0">
        <span className="text-iris-primary text-xl md:text-2xl font-bold animate-pulse">✦</span>
        <div className="flex flex-col md:flex-row md:items-baseline gap-1 md:gap-4 min-w-0">
          <h2 className="text-xl md:text-3xl font-bold tracking-tighter text-inherit uppercase iris-border">
            {title}
          </h2>
          {subtitle && (
            <span className="text-base md:text-xl text-iris-brown/70 font-serif italic">
              {subtitle}
            </span>
          )}
        </div>
      </div>
      {onClick && (
        <button
          onClick={onClick}
          aria-label="MORE"
          className="shrink-0 p-2 md:px-6 md:py-2 border border-iris-primary text-iris-primary hover:bg-iris-primary hover:text-white transition-all font-bold text-[10px] md:text-xs tracking-widest uppercase flex items-center gap-2"
        >
          <span className="hidden md:inline">MORE</span>
          <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
};
