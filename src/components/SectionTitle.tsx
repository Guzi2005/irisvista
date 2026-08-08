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
    <div className={cn("flex items-center justify-between mb-12 border-b border-iris-secondary/20 pb-6 group", className)}>
      <div className="flex items-center gap-4">
        <span className="text-iris-primary text-2xl font-bold animate-pulse">✦</span>
        <div className="flex flex-col md:flex-row md:items-baseline gap-1 md:gap-4">
          <h2 className="text-3xl font-bold tracking-tighter text-inherit uppercase iris-border">
            {title}
          </h2>
          {subtitle && (
            <span className="text-xl text-iris-brown/70 font-serif italic">
              {subtitle}
            </span>
          )}
        </div>
      </div>
      {onClick && (
        <button 
          onClick={onClick}
          className="px-6 py-2 border border-iris-primary text-iris-primary hover:bg-iris-primary hover:text-white transition-all font-bold text-xs tracking-widest uppercase flex items-center gap-2"
        >
          VIEW MORE <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
};
