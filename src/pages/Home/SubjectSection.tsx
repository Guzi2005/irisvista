import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SectionTitle } from '@/src/components/SectionTitle';

interface SubGarment {
  garment_type_id: number;
  garment_name: string;
  label: string;
  coverImage: string;
}

const OTHER_GARMENTS: SubGarment[] = [
  { garment_type_id: 3, garment_name: '百家衣', label: 'HUNDRED-FAMILY ROBE', coverImage: '/百家衣.png' },
  { garment_type_id: 5, garment_name: '色动赤古里', label: 'Saekdong Jeogori', coverImage: '/The Soul of 한국.jpg' },
];

export const SubjectSection = () => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);

  return (
    <section id="subject" className="py-32 px-6 md:px-12 bg-iris-brand-deep text-white">
      <SectionTitle
        title="SUBJECT"
        subtitle="服饰主题"
        className="border-white/20"
      />
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12">
          {/* Card 1: 藏族邦典 */}
          <div
            className="group relative h-[480px] straight-border border-white/10 overflow-hidden cursor-pointer magazine-card-hover"
            onClick={() => navigate('/garment/1')}
          >
            <img
              src="/subject_bangdian.jpg"
              alt="藏族邦典"
              className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:opacity-90 transition-all duration-1000 group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-iris-brand-deep via-transparent to-transparent" />
            <div className="absolute bottom-0 left-0 p-8 w-full">
              <div className="h-1 w-12 bg-iris-primary mb-4 group-hover:w-full transition-all duration-500" />
              <h3 className="text-3xl font-serif text-white mb-2">
                藏族邦典
              </h3>
              <p className="text-white/40 text-xs font-bold tracking-widest uppercase">
                TIBETAN BANGDIAN
              </p>
            </div>
          </div>

          {/* Card 2: 彝族百褶裙 */}
          <div
            className="group relative h-[480px] straight-border border-white/10 overflow-hidden cursor-pointer magazine-card-hover"
            onClick={() => navigate('/garment/2')}
          >
            <img
              src="/百褶裙里藏着妈妈不轻易说出口的爱 - 小红书.webp"
              alt="彝族百褶裙"
              className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:opacity-90 transition-all duration-1000 group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-iris-brand-deep via-transparent to-transparent" />
            <div className="absolute bottom-0 left-0 p-8 w-full">
              <div className="h-1 w-12 bg-iris-gold mb-4 group-hover:w-full transition-all duration-500" />
              <h3 className="text-3xl font-serif text-white mb-2">
                彝族百褶裙
              </h3>
              <p className="text-white/40 text-xs font-bold tracking-widest uppercase">
                YI PLEATED SKIRT
              </p>
            </div>
          </div>

          {/* Card 3: 其他服饰 — 点击展开 */}
          <div className="relative">
            {/* Main card (toggles expansion) */}
            <div
              className="group relative h-[480px] straight-border border-white/10 overflow-hidden cursor-pointer magazine-card-hover"
              onClick={() => setExpanded(!expanded)}
            >
              <img
                src="/other_garments_bg.jpg"
                alt="其他服饰"
                className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:opacity-90 transition-all duration-1000 group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-iris-brand-deep via-transparent to-transparent" />
              <div className="absolute bottom-0 left-0 p-8 w-full">
                <div className="h-1 w-12 bg-iris-gold mb-4 group-hover:w-full transition-all duration-500" />
                <h3 className="text-3xl font-serif text-white mb-2">
                  其他服饰
                </h3>
                <p className="text-white/40 text-xs font-bold tracking-widest uppercase">
                  OTHER GARMENTS
                </p>
                <p className="text-white/25 text-xs mt-3">
                  点击展开 · {OTHER_GARMENTS.length} ITEMS
                </p>
              </div>
              {/* Expand arrow — visual indicator only */}
              <div className="absolute top-6 right-6 pointer-events-none">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={`text-white/30 group-hover:text-iris-gold transition-colors duration-300 ${expanded ? 'rotate-90' : ''}`}>
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </div>
            </div>

            {/* Expanded sub-cards (hidden until clicked) */}
            <div className={`grid grid-cols-2 gap-4 mt-4 transition-all duration-700 overflow-hidden ${expanded ? 'max-h-[600px] opacity-100 translate-y-0' : 'max-h-0 opacity-0 -translate-y-4'}`}>
              {OTHER_GARMENTS.map((item) => (
                <div
                  key={item.garment_type_id}
                  className="relative aspect-square rounded overflow-hidden border border-white/10 group/sub cursor-pointer magazine-card-hover"
                  onClick={() => navigate(`/garment/${item.garment_type_id}`)}
                >
                  <img
                    src={item.coverImage}
                    alt={item.garment_name}
                    className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover/sub:opacity-90 transition-all duration-700 group-hover/sub:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <div className="absolute bottom-0 left-0 p-4 w-full">
                    <h4 className="text-white font-serif text-lg">{item.garment_name}</h4>
                    <p className="text-white/40 text-[9px] font-bold tracking-widest uppercase mt-1">{item.label}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
