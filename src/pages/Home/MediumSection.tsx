import React, { useState, Component } from 'react';
import { useNavigate } from 'react-router-dom';
import { Palette, Droplets, Upload, MessageSquare, Brush, AlertTriangle } from 'lucide-react';
import { UploadModal } from '@/src/components/UploadModal';

// ---- Error Boundary: prevents UploadModal crash from blanking the whole page ----
class UploadErrorBoundary extends Component<
  { children: React.ReactNode; onReset: () => void },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMsg: error.message || '未知渲染错误' };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[UploadModal ErrorBoundary]', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative bg-[#16181f] border border-red-500/30 rounded-xl w-full max-w-md mx-4 p-8 text-center">
            <AlertTriangle size={40} className="text-red-400 mx-auto mb-4" />
            <h3 className="text-white font-bold text-lg mb-2">上传模块加载失败</h3>
            <p className="text-gray-400 text-sm mb-1">{this.state.errorMsg}</p>
            <p className="text-gray-600 text-xs mb-6">请刷新页面后重试，或将此错误信息反馈给开发者</p>
            <button
              onClick={() => { this.setState({ hasError: false }); this.props.onReset(); }}
              className="px-6 py-2 bg-iris-primary hover:bg-iris-primary/90 text-white text-sm font-bold rounded-lg transition-colors"
            >
              关闭并重试
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const MediumSection = () => {
  const navigate = useNavigate();
  const [uploadOpen, setUploadOpen] = useState(false);

  const links = [
    { id: 1, icon: <Palette size={28} />, label: "色彩库", sub: "SPECTRUM", action: () => navigate('/color-spectrum') },
    { id: 2, icon: <Droplets size={28} />, label: "染料百科", sub: "DYES", action: () => navigate('/dye-encyclopedia') },
    { id: 3, icon: <Upload size={28} />, label: "我要上传", sub: "UPLOAD", action: () => setUploadOpen(true) },
    { id: 4, icon: <MessageSquare size={28} />, label: "专家点评", sub: "EXPERTS", action: () => navigate('/expert-reviews') },
    { id: 5, icon: <Brush size={28} />, label: "虹织工坊", sub: "IRISLOOM", action: () => navigate('/iris-loom') },
  ];

  return (
    <>
      <section id="medium" className="bg-iris-dark-teal py-12 md:py-20 px-6 md:px-12 flex flex-wrap items-center justify-center gap-10 md:gap-32 relative overflow-hidden">
        {/* Decorative Rainbow Line */}
        <div className="absolute top-0 left-0 w-full h-[3px] bg-iris-rainbow" />
        
        {links.map(link => (
          <div 
            key={link.id} 
            className="flex flex-col items-center gap-5 group cursor-pointer"
            onClick={link.action}
          >
            <div className="w-20 h-20 bg-white/5 border border-white/10 flex items-center justify-center text-iris-secondary group-hover:bg-iris-brand group-hover:text-white group-hover:scale-110 group-hover:border-transparent transition-all duration-500 relative">
              {link.icon}
              <div className="absolute inset-0 bg-iris-rainbow opacity-0 group-hover:opacity-20 transition-opacity" />
            </div>
            <div className="text-center">
              <h4 className="text-white font-bold text-base tracking-wide group-hover:text-iris-primary transition-colors">{link.label}</h4>
              <p className="text-white/30 text-[10px] font-bold tracking-widest uppercase mt-1">
                {link.sub}
              </p>
            </div>
          </div>
        ))}
      </section>

      {uploadOpen && (
        <UploadErrorBoundary onReset={() => setUploadOpen(false)}>
          <UploadModal isOpen={uploadOpen} onClose={() => setUploadOpen(false)} />
        </UploadErrorBoundary>
      )}
    </>
  );
};
