import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Navbar } from '@/src/components/Navbar';
import { HeroSection } from './HeroSection';
import { PhotoArchive } from './PhotoArchive';
import { PaletteSection } from './PaletteSection';
import { SubjectSection } from './SubjectSection';
import { MediumSection } from './MediumSection';
import { ArticlesSection } from './ArticlesSection';
import { CraftsSection } from './CraftsSection';
import { MapSection } from './MapSection';
import { AuthModal } from '@/src/components/AuthModal';
import { useIsMobile } from '@/src/lib/useIsMobile';

export const HomePage = () => {
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [heroEntered, setHeroEntered] = useState(false);
  const location = useLocation();
  const isMobile = useIsMobile();

  useEffect(() => {
    const state = location.state as { scrollTo?: string } | null;
    const params = new URLSearchParams(location.search);
    const scrollTo = state?.scrollTo || params.get('scrollTo');
    const shouldScroll = scrollTo === 'quick-entry' || !!scrollTo;

    if (shouldScroll) {
      setHeroEntered(true);
      window.history.replaceState({}, document.title, window.location.pathname);
      const timer = setTimeout(() => {
        const el =
          document.getElementById(scrollTo === 'quick-entry' ? 'quick-entry' : scrollTo || '') ||
          document.getElementById('quick-entry');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [location.state, location.search]);

  useEffect(() => {
    if (!isMobile || heroEntered) {
      document.body.style.overflow = '';
      return;
    }
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobile, heroEntered]);

  const heroMode = !isMobile ? 'desktop' : heroEntered ? 'compact' : 'cover';

  return (
    <div className="flex flex-col min-h-screen selection:bg-iris-gold/30">
      {(heroMode !== 'cover') && (
        <Navbar onOpenAuth={() => setIsAuthModalOpen(true)} />
      )}
      <main className="relative">
        {heroMode === 'desktop' ? (
          <div className="relative h-[180vh]">
            <div className="sticky top-0 h-screen overflow-hidden">
              <HeroSection mode="desktop" />
            </div>
          </div>
        ) : (
          <div
            className="relative overflow-hidden transition-[height] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ height: heroMode === 'cover' ? '100dvh' : '33dvh' }}
          >
            <HeroSection mode={heroMode} onEnter={() => setHeroEntered(true)} />
          </div>
        )}

        <div id="quick-entry" className="relative z-30 bg-white">
          <PhotoArchive />
          <PaletteSection />
          <SubjectSection />
          <MediumSection />
          <ArticlesSection />
          <CraftsSection />
          <MapSection />
        </div>
      </main>
      <Footer />

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </div>
  );
};

const Footer = () => (
  <footer className="bg-iris-accent py-16 md:py-20 px-6 md:px-12 text-iris-secondary">
    <div className="grid grid-cols-1 md:grid-cols-4 gap-12 border-b border-white/10 pb-16">
      <div className="col-span-1 md:col-span-2">
        <h2 className="text-3xl font-serif text-white mb-6">云上虹 | IrisVista</h2>
        <p className="max-w-md text-white/50 leading-relaxed font-light">
          一个专注于民族服饰色彩文化的数字化存档与传播平台。
          我们致力于用技术挖掘千年遗产中的色彩密码，连接古老技艺与现代审美。
        </p>
      </div>
      <div>
        <h4 className="text-white text-xs font-bold tracking-widest uppercase mb-6">平台导航</h4>
        <ul className="flex flex-col gap-3 text-sm">
          <li><a href="#archive" className="hover:text-iris-gold transition-colors">摄影档案</a></li>
          <li><a href="#palette" className="hover:text-iris-gold transition-colors">色彩库</a></li>
          <li><a href="#subject" className="hover:text-iris-gold transition-colors">服饰主题</a></li>
          <li><a href="#map" className="hover:text-iris-gold transition-colors">地区地图</a></li>
        </ul>
      </div>
      <div>
        <h4 className="text-white text-xs font-bold tracking-widest uppercase mb-6">联系我们</h4>
        <p className="text-sm font-light leading-relaxed">
          荧光小鼠工作室<br />
          <a href="https://florenscentmice.fun" className="hover:text-iris-gold transition-colors" target="_blank" rel="noopener noreferrer">florenscentmice.fun</a><br />
          2024301121018@whu.edu.cn
        </p>
      </div>
    </div>
    <div className="mt-8 flex flex-col md:flex-row justify-between items-center text-[10px] tracking-widest uppercase font-bold text-white/30">
      <p>© 2026 IRISVISTA PROJECT. ALL RIGHTS RESERVED.</p>
      <div className="flex gap-6 mt-4 md:mt-0">
        <a href="#" className="hover:text-white transition-colors">PRIVACY POLICY</a>
        <a href="#" className="hover:text-white transition-colors">TERMS OF SERVICE</a>
      </div>
    </div>
  </footer>
);
