import React from 'react';
import { cn } from '@/src/lib/utils';
import { rgbToHex, type StripeEntry } from '@/src/utils/colorUtils';

interface StripeVisProps {
  stripes: StripeEntry[];
  className?: string;
}

export const StripeVis: React.FC<StripeVisProps> = ({ stripes, className }) => {
  // 计算总 ratio 用于按比例分配高度
  const totalRatio = stripes.reduce((s, st) => s + st.ratio, 0) || 100;

  return (
    <div className={cn("flex flex-col h-full w-full", className)}>
      {stripes.map((stripe, idx) => {
        const heightPct = (stripe.ratio / totalRatio) * 100;
        return (
          <div
            key={idx}
            style={{
              height: `${heightPct}%`,
              backgroundColor: rgbToHex(stripe.r, stripe.g, stripe.b),
            }}
            className="w-full relative group/stripe"
            title={`${stripe.name} (${stripe.r},${stripe.g},${stripe.b})`}
          >
            <div className="absolute left-full ml-2 top-1/2 -translate-y-1/2 px-2 py-1 bg-iris-dark-brown text-white text-[10px] whitespace-nowrap opacity-0 group-hover/stripe:opacity-100 transition-opacity pointer-events-none z-10">
              {stripe.name} ({stripe.r},{stripe.g},{stripe.b})
            </div>
          </div>
        );
      })}
    </div>
  );
};
