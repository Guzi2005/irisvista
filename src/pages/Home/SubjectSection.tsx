import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SectionTitle } from '@/src/components/SectionTitle';
import { supabase } from '@/src/lib/supabase';

interface SubGarment {
  garment_type_id: number;
  garment_name: string;
  label: string;
  coverImage: string;
}

const FEATURED = [
  { garment_type_id: 1, garment_name: '藏族邦典', label: 'TIBETAN BANGDIAN', coverImage: '/subject_bangdian.webp' },
  { garment_type_id: 2, garment_name: '彝族百褶裙', label: 'YI PLEATED SKIRT', coverImage: '/百褶裙里藏着妈妈不轻易说出口的爱 - 小红书.webp' },
];

const FALLBACK_OTHERS: SubGarment[] = [
  { garment_type_id: 3, garment_name: '百家衣', label: 'HUNDRED-FAMILY ROBE', coverImage: '/baijiayi.webp' },
  { garment_type_id: 5, garment_name: '色动赤古里', label: 'Saekdong Jeogori', coverImage: '/saekdong.webp' },
];

const COVER_BY_NAME: Record<string, string> = {
  '百家衣': '/baijiayi.webp',
  '色动赤古里': '/saekdong.webp',
};

const REQUESTS_KEY = 'irisvista_theme_requests';

function latinize(name: string) {
  return name.replace(/[^\w\u4e00-\u9fa5]+/g, ' ').trim().toUpperCase() || 'GARMENT';
}

export const SubjectSection = () => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [others, setOthers] = useState<SubGarment[]>(FALLBACK_OTHERS);
  const [showRequest, setShowRequest] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [reqStatus, setReqStatus] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('garment_types')
        .select('garment_type_id, garment_name, pattern_type')
        .order('garment_type_id');
      if (cancelled || error || !data?.length) return;
      const extra = data
        .filter((g: any) => ![1, 2].includes(g.garment_type_id) && g.garment_name !== '其他服饰')
        .map((g: any) => ({
          garment_type_id: g.garment_type_id,
          garment_name: g.garment_name,
          label: (g.pattern_type || latinize(g.garment_name)).toString().toUpperCase(),
          coverImage: COVER_BY_NAME[g.garment_name] || '/other_garments_bg.webp',
        }));
      if (extra.length) setOthers(extra);
    })();
    return () => { cancelled = true; };
  }, []);

  const submitRequest = async () => {
    const name = reqName.trim();
    if (!name) {
      setReqStatus('请填写服饰名称');
      return;
    }
    const payload = {
      garment_name: name,
      cover_note: reqNote.trim() || null,
      status: 'pending',
    };
    try {
      const { error } = await supabase.from('garment_theme_requests').insert(payload);
      if (error) throw error;
      setReqStatus('已提交，管理员通过后会出现在「其他服饰」下');
    } catch {
      const existing = JSON.parse(localStorage.getItem(REQUESTS_KEY) || '[]');
      existing.unshift({ ...payload, created_at: Date.now() });
      localStorage.setItem(REQUESTS_KEY, JSON.stringify(existing.slice(0, 30)));
      setReqStatus('已记下申请。审核表尚未上线时会先存在本机，展览后由管理员导入。');
    }
    setReqName('');
    setReqNote('');
  };

  return (
    <section id="subject" className="py-16 md:py-32 px-4 md:px-12 bg-iris-brand-deep text-white scroll-mt-16">
      <SectionTitle
        title="SUBJECT"
        subtitle="服饰主题"
        className="border-white/20"
      />
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12">
          {FEATURED.map((item) => (
            <div
              key={item.garment_type_id}
              className="group relative aspect-[3/1] md:aspect-auto md:h-[480px] straight-border border-white/10 overflow-hidden cursor-pointer magazine-card-hover"
              onClick={() => navigate(`/garment/${item.garment_type_id}`)}
            >
              <img
                src={item.coverImage}
                loading="lazy"
                decoding="async"
                alt={item.garment_name}
                className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:opacity-90 transition-all duration-1000 group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-iris-brand-deep via-transparent to-transparent" />
              <div className="absolute bottom-0 left-0 p-4 md:p-8 w-full">
                <div className="h-1 w-12 bg-iris-primary mb-3 md:mb-4 group-hover:w-full transition-all duration-500" />
                <h3 className="text-xl md:text-3xl font-serif text-white mb-1 md:mb-2">
                  {item.garment_name}
                </h3>
                <p className="text-white/40 text-xs font-bold tracking-widest uppercase">
                  {item.label}
                </p>
              </div>
            </div>
          ))}

          <div className="relative">
            <div
              className="group relative aspect-[3/1] md:aspect-auto md:h-[480px] straight-border border-white/10 overflow-hidden cursor-pointer magazine-card-hover"
              onClick={() => setExpanded(!expanded)}
            >
              <img
                src="/other_garments_bg.webp"
                loading="lazy"
                decoding="async"
                alt="其他服饰"
                className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:opacity-90 transition-all duration-1000 group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-iris-brand-deep via-transparent to-transparent" />
              <div className="absolute bottom-0 left-0 p-4 md:p-8 w-full">
                <div className="h-1 w-12 bg-iris-gold mb-2 md:mb-4 group-hover:w-full transition-all duration-500" />
                <h3 className="text-xl md:text-3xl font-serif text-white mb-1 md:mb-2">
                  其他服饰
                </h3>
                <p className="text-white/40 text-xs font-bold tracking-widest uppercase">
                  OTHER GARMENTS
                </p>
                <p className="text-white/25 text-xs mt-3">
                  点击展开 · {others.length} ITEMS
                </p>
              </div>
              <div className="absolute top-6 right-6 pointer-events-none">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={`text-white/30 group-hover:text-iris-gold transition-colors duration-300 ${expanded ? 'rotate-90' : ''}`}>
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </div>
            </div>

            <div className={`grid grid-cols-2 gap-4 mt-4 transition-all duration-700 overflow-hidden ${expanded ? 'max-h-[900px] opacity-100 translate-y-0' : 'max-h-0 opacity-0 -translate-y-4'}`}>
              {others.map((item) => (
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
              <button
                type="button"
                onClick={() => setShowRequest(true)}
                className="relative aspect-square rounded overflow-hidden border border-dashed border-white/25 text-white/70 hover:text-white hover:border-iris-gold/60 transition-colors flex flex-col items-center justify-center gap-2"
              >
                <span className="text-2xl leading-none">+</span>
                <span className="text-xs tracking-widest uppercase">申请新主题</span>
              </button>
            </div>
          </div>
        </div>

        {showRequest && (
          <div className="mt-8 max-w-xl border border-white/15 bg-black/20 p-5">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-serif text-lg">申请新服饰主题</h4>
              <button type="button" onClick={() => setShowRequest(false)} className="text-white/40 text-sm">关闭</button>
            </div>
            <input
              value={reqName}
              onChange={(e) => setReqName(e.target.value)}
              placeholder="服饰名称，如：羌族云云鞋"
              className="w-full mb-3 bg-white/5 border border-white/15 px-3 py-2.5 text-sm outline-none"
            />
            <textarea
              value={reqNote}
              onChange={(e) => setReqNote(e.target.value)}
              placeholder="来源、地区或封面建议（可选）"
              rows={3}
              className="w-full mb-3 bg-white/5 border border-white/15 px-3 py-2.5 text-sm outline-none resize-none"
            />
            <button
              type="button"
              onClick={submitRequest}
              className="w-full py-2.5 bg-iris-gold text-iris-dark-brown text-sm font-bold"
            >
              提交申请
            </button>
            {reqStatus && <p className="mt-3 text-xs text-white/60">{reqStatus}</p>}
          </div>
        )}
      </div>
    </section>
  );
};
