import React, { useState, useRef, useEffect } from 'react';
import { X, Image as ImageIcon, MapPin, Tag, FileText, Plus, Trash2 } from 'lucide-react';
import { supabaseAdminInsert, storageUpload } from '../lib/supabase';
import { IrisLoomPanel } from './IrisLoomPanel';
import { CropPanel } from './CropPanel';
import { useAuth } from '../contexts/AuthContext';
import { CHINA_REGIONS } from '../data/chinaRegions';
import { saveGuestDraft } from '../lib/guestStore';
import { useIsMobile } from '../lib/useIsMobile';

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// ---- 下拉数据类型 ----
interface GarmentType {
  garment_type_id: number;
  garment_name: string;
  pattern_type: string;
}
interface Region {
  region_id: number;
  region_name: string;
  parent_region_id: number | null;
}

const ETHNIC_OPTIONS = [
  { value: 1, label: '藏族' },
  { value: 2, label: '彝族' },
  { value: 3, label: '朝鲜族' },
  { value: 4, label: '羌族' },
  { value: 5, label: '汉族' },
];

const AUTHENTICITY_OPTIONS = [
  { value: 'unverified', label: '未鉴定', desc: '待确认归属和场景' },
  { value: 'authentic', label: '正宗传统', desc: '日常/节庆/仪式穿着' },
  { value: 'artifact', label: '文物/馆藏', desc: '博物馆或私人收藏实物' },
  { value: 'modern', label: '现代复刻', desc: '融入现代设计元素' },
  { value: 'daily_wear', label: '常服', desc: '日常穿着的民族服饰' },
  { value: 'formal_wear', label: '礼服', desc: '节庆/婚礼/仪式等正式场合' },
  { value: 'stage', label: '舞台/表演', desc: '藏戏/非遗展示/演出' },
  { value: 'travel_photo', label: '旅拍写真', desc: '旅游摄影作品' },
  { value: 'exhibition', label: '博物馆展陈', desc: '展览现场拍摄' },
  { value: 'publication', label: '出版物', desc: '书籍/画册/论文' },
  { value: 'film_tv', label: '影视剧照', desc: '电影/纪录片/剧集截图' },
  { value: 'fashion', label: '时装走秀', desc: '时装秀场照片' },
];

export const UploadModal = ({ isOpen, onClose }: UploadModalProps) => {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const isGuest = !user;
  const lastFileRef = useRef<File | null>(null);
  const [activeTab] = useState<'image'>('image');
  const [phase, setPhase] = useState<'upload' | 'form' | 'crop' | 'irisloom'>('upload');
  const [irisImageUrl, setIrisImageUrl] = useState<string>('');
  const [irisImageId, setIrisImageId] = useState<number | undefined>(undefined);
  const [cropImages, setCropImages] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string>(''); // Storage 已上传 URL
  const [result, setResult] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ---- Image form state（完整版） ----
  const [imgTitle, setImgTitle] = useState('');
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [imgEthnicId, setImgEthnicId] = useState<number | ''>('');
  const [imgDescription, setImgDescription] = useState('');
  const [imgAuthenticity, setImgAuthenticity] = useState<string[]>(['unverified']);
  const [customTags, setCustomTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [showCustomTagInput, setShowCustomTagInput] = useState(false);
  // garment types multi-select
  const [garmentTypes, setGarmentTypes] = useState<GarmentType[]>([]);
  const [selectedGarments, setSelectedGarments] = useState<Set<number>>(new Set());
  const [regions, setRegions] = useState<Region[]>(
    CHINA_REGIONS.map((r) => ({
      region_id: r.region_id,
      region_name: r.region_name,
      parent_region_id: r.parent_region_id,
    }))
  );
  const [dbRegions, setDbRegions] = useState<Region[]>([]);
  // region cascade (3-level: province → city → district)
  const [selectedProvince, setSelectedProvince] = useState<number | ''>('');
  const [selectedCity, setSelectedCity] = useState<number | ''>('');
  const [selectedDistrict, setSelectedDistrict] = useState<number | ''>('');
  // fuzzy search
  const [regionSearch, setRegionSearch] = useState('');
  const [regionSearchResults, setRegionSearchResults] = useState<{id:number;name:string;path:string;level:number}[]>([]);
  const [showRegionDropdown, setShowRegionDropdown] = useState(false);


  // ---- Fetch reference data on mount ----
  useEffect(() => {
    if (!isOpen) return;
    const fetchRefData = async () => {
      const baseUrl = import.meta.env.VITE_SUPABASE_URL;
      const apiKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const h = {
        'apikey': apiKey,
        'Authorization': `Bearer ${apiKey}`,
      };
      try {
        const [gtRes, regRes] = await Promise.all([
          fetch(`${baseUrl}/rest/v1/garment_types?order=garment_type_id`, { headers: h }),
          fetch(`${baseUrl}/rest/v1/regions?order=region_id`, { headers: h }),
        ]);
        if (gtRes.ok) {
          const raw = await gtRes.json();
          raw.sort((a: GarmentType, b: GarmentType) => {
            if (a.garment_name === '其他服饰') return 1;
            if (b.garment_name === '其他服饰') return -1;
            return a.garment_type_id - b.garment_type_id;
          });
          setGarmentTypes(raw);
        }
        if (regRes.ok) {
          const dbList = await regRes.json();
          setDbRegions(dbList);
        }
      } catch (e) {
        console.warn('UploadModal: 获取参考数据失败，使用空列表', e);
      }
    };
    fetchRefData();
  }, [isOpen]);

  // Reset state when closing
  useEffect(() => {
    if (!isOpen) {
      setSelectedGarments(new Set());
      setSelectedProvince('');
      setSelectedCity('');
      setSelectedDistrict('');
      setRegionSearch('');
      setRegionSearchResults([]);
      setShowRegionDropdown(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // ---- Computed: region cascade (3-level) ----
  const regionById = new Map(regions.map(r => [r.region_id, r]));
  const parentMap = new Map(regions.map(r => [r.region_id, r.parent_region_id]));
  const provinces = regions.filter(r => r.parent_region_id === null);
  const cities = regions.filter(r =>
    selectedProvince !== '' && r.parent_region_id === selectedProvince
  );
  const districts = regions.filter(r =>
    selectedCity !== '' && r.parent_region_id === selectedCity
  );
  // Fuzzy search path map
  const regionPathMap = React.useMemo(() => {
    return regions.map(r => {
      let path = r.region_name;
      let p = r;
      while (p.parent_region_id && regionById.has(p.parent_region_id)) {
        p = regionById.get(p.parent_region_id)!;
        path = p.region_name + ' > ' + path;
      }
      const level = r.parent_region_id === null ? 1
        : (parentMap.get(r.parent_region_id) && regionById.get(parentMap.get(r.parent_region_id)!)?.parent_region_id !== null) ? 3 : 2;
      return { id: r.region_id, name: r.region_name, path, level };
    });
  }, [regions]);

  // Handle fuzzy search input
  const handleRegionSearch = (query: string) => {
    setRegionSearch(query);
    if (!query.trim()) {
      setRegionSearchResults([]);
      setShowRegionDropdown(false);
      return;
    }
    const q = query.trim().toLowerCase();
    const matches = regionPathMap
      .filter(r => r.name.toLowerCase().includes(q) || r.path.toLowerCase().includes(q))
      .slice(0, 15);
    setRegionSearchResults(matches);
    setShowRegionDropdown(matches.length > 0);
  };

  const selectFuzzyRegion = (id: number, level: number) => {
    setRegionSearch('');
    setShowRegionDropdown(false);
    const region = regionById.get(id);
    if (!region) return;

    if (level === 1) {
      setSelectedProvince(id);
      setSelectedCity('');
      setSelectedDistrict('');
    } else if (level === 2) {
      setSelectedProvince(parentMap.get(id) ?? '');
      setSelectedCity(id);
      setSelectedDistrict('');
    } else {
      const cityId = parentMap.get(id);
      const provId = cityId ? parentMap.get(cityId) : null;
      setSelectedProvince(provId ?? '');
      setSelectedCity(cityId ?? '');
      setSelectedDistrict(id);
    }
  };

  // ---- Garment type toggle ----
  const toggleGarment = (id: number) => {
    setSelectedGarments(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const processFile = async (file: File) => {
    lastFileRef.current = file;
    setImgFile(file);
    setImgPreview(null);
    setUploading(true);
    setUploadedUrl('');
    setResult(null);

    // 1. 本地预览
    const reader = new FileReader();
    reader.onload = (ev) => setImgPreview(ev.target?.result as string);
    reader.readAsDataURL(file);

    // 2. 游客只留在本机；登录用户才上传到 Storage
    let uploadSuccess = false;
    try {
      if (isGuest) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader2 = new FileReader();
          reader2.onload = (ev) => resolve(String(ev.target?.result || ''));
          reader2.onerror = () => reject(new Error('读取图片失败'));
          reader2.readAsDataURL(file);
        });
        setUploadedUrl(dataUrl);
        setResult('游客预览已就绪，提交后只会留在本机，刷新页面即消失');
        uploadSuccess = true;
      } else {
        const ext     = file.name.split('.').pop() || 'jpg';
        const path    = `photos/${Date.now()}.${ext}`;
        const { publicUrl } = await storageUpload(file, 'images', path);
        setUploadedUrl(publicUrl);
        setResult('图片上传成功！请填写下方信息后提交');
        uploadSuccess = true;
      }
    } catch (e: any) {
      setResult('上传失败: ' + (e.message || '未知错误'));
    } finally {
      setUploading(false);
      // 确保 phase 在 uploading 置 false 之后切换，避免 React 批处理吞掉状态
      if (uploadSuccess) {
        setTimeout(() => setPhase('form'), 0);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) processFile(file);
  };

  // Ctrl+V paste — only when modal open
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: ClipboardEvent) => {
      const file = e.clipboardData?.files?.[0];
      if (file && file.type.startsWith('image/')) {
        e.preventDefault();
        processFile(file);
      }
    };
    window.addEventListener('paste', handler);
    return () => window.removeEventListener('paste', handler);
  }, [isOpen]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setResult(null);

    try {

      // === VALIDATION ===
      if (!uploadedUrl) { setResult('请先选择并上传图片'); setSubmitting(false); return; }
      if (!imgTitle.trim()) { setResult('请填写图片标题'); setSubmitting(false); return; }

      const selectedId = selectedDistrict || selectedCity || selectedProvince;
      const chinaName = CHINA_REGIONS.find((r) => r.region_id === selectedId)?.region_name;
      const dbMatch = chinaName
        ? dbRegions.find((r) => r.region_name === chinaName || r.region_name === chinaName.replace(/市$/, ''))
        : undefined;
      const effectiveRegionId = isGuest ? selectedId : (dbMatch?.region_id ?? '');

      if (isGuest) {
        saveGuestDraft({
          title: imgTitle.trim(),
          image: uploadedUrl,
          description: imgDescription.trim() || undefined,
        });
        setResult('已保存为游客草稿（仅本机，不进公共档案）');
        setIrisImageUrl(uploadedUrl);
        setIrisImageId(undefined);
        setPhase(isMobile ? 'irisloom' : 'crop');
        setImgTitle(''); setImgFile(null); setImgPreview(null);
        setImgDescription(''); setImgAuthenticity(['unverified']); setCustomTags([]);
        return;
      }

      const imagePayload: Record<string, any> = {
        title: imgTitle.trim(),
        image_url: uploadedUrl,
        thumbnail_url: uploadedUrl,
        description: imgDescription.trim() || null,
        ethnic_id: imgEthnicId !== '' ? imgEthnicId : null,
        region_id: effectiveRegionId !== '' ? effectiveRegionId : null,
        authenticity_tag: [...imgAuthenticity, ...customTags].join(','),
      };

      // 1. Insert into images table via service_role (bypass RLS)
      const inserted = await supabaseAdminInsert('images', imagePayload);
      const imageId: number | null = inserted?.[0]?.image_id ?? null;

      // 2. Insert into image_garments join table (if any selected)
      if (imageId && selectedGarments.size > 0) {
        const garmentRows = Array.from(selectedGarments).map(gid => ({
          image_id: imageId,
          garment_type_id: gid,
          notes: null,
        }));
        try {
          await supabaseAdminInsert('image_garments', garmentRows);
        } catch (e: any) {
          console.warn('图片已保存但服饰关联写入失败:', e.message);
        }
      }

      setResult(`图片上传成功！${selectedGarments.size > 0 ? `（关联 ${selectedGarments.size} 个服饰类型）` : ''}`);
      // 进入特写图取样阶段；手机跳过裁切，走简化虹织
      setIrisImageUrl(uploadedUrl);
      setIrisImageId(imageId || undefined);
      setPhase(isMobile ? 'irisloom' : 'crop');
      // 只重置表单状态，不重置 uploadedUrl
      setImgTitle(''); setImgFile(null); setImgPreview(null);
      setImgDescription(''); setImgAuthenticity(['unverified']); setCustomTags([]);
    } finally {
      setSubmitting(false);
    }
  };

  // ==================== RENDER ====================
  return (
    <div
      className={`fixed inset-0 z-[200] flex ${isMobile ? 'items-end' : 'items-center justify-center'}`}
      onClick={onClose}
      onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}
      onDrop={e => { e.preventDefault(); e.stopPropagation(); }}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className={`relative bg-[#fcf9f4] border border-iris-secondary/30 w-full shadow-2xl overflow-y-auto ${
          isMobile
            ? 'rounded-t-2xl mx-0 max-h-[92dvh] min-h-0 pb-[env(safe-area-inset-bottom)]'
            : `rounded-xl mx-4 max-h-[95vh] min-h-[500px] ${phase === 'irisloom' ? 'max-w-6xl' : 'max-w-3xl'}`
        }`}
        onClick={e => e.stopPropagation()}
      >
        {isMobile && <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-black/15" />}
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-iris-secondary/20 shrink-0">
          <h2 className="text-iris-dark-brown font-serif font-bold text-lg">
            {phase === 'irisloom' ? '色卡提取' : phase === 'crop' ? '特写图取样' : isGuest ? '游客体验上传' : '数据上传'}
          </h2>
          <button
            onClick={() => { setPhase('upload'); setIrisImageUrl(''); setCropImages([]); onClose(); }}
            className="text-iris-dark-brown/30 hover:text-iris-dark-brown transition-colors p-1"
          >
            <X size={20} />
          </button>
        </div>
        {isGuest && (
          <div className="px-5 py-2 bg-amber-50 border-b border-amber-200/70 text-[11px] text-amber-800">
            当前是游客共用视角：可体验虹织与上传，内容只留在本机，刷新页面后消失，不会进入公共档案。
          </div>
        )}

        {/* CROP Phase */}
        {phase === 'crop' && irisImageUrl ? (
          <div className="p-5 flex flex-col" style={{ height: 'calc(95vh - 80px)' }}>
            <CropPanel
              imageUrl={irisImageUrl}
              onDone={(crops) => {
                const urls = crops.map(c => c.dataUrl);
                setCropImages(urls);
                setPhase('irisloom');
              }}
              onSkip={() => {
                setCropImages([]);
                setPhase('irisloom');
              }}
            />
          </div>
        ) : phase === 'irisloom' && irisImageUrl ? (
          <div className="p-5">
            {isMobile && (
              <div className="mb-4 rounded-lg border border-iris-secondary/20 bg-white px-3 py-2 text-[11px] text-iris-dark-brown/70">
                手机走简化取色：单指点选取样即可。完整画布（裁切 / 多列织造）请用电脑打开虹织工坊。
              </div>
            )}
            <IrisLoomPanel
              imageUrl={cropImages.length > 0 ? cropImages[0] : irisImageUrl}
              imageId={irisImageId}
              onDone={() => {
                // Reset everything and close
                setPhase('upload');
                setIrisImageUrl('');
                setIrisImageId(undefined);
                setCropImages([]);
                setImgTitle(''); setImgFile(null); setImgPreview(null);
                setImgEthnicId(''); setImgDescription('');
                setImgAuthenticity(['unverified']); setCustomTags([]);
                setSelectedGarments(new Set());
                setSelectedProvince(''); setSelectedCity('');
                onClose();
              }}
              onClose={() => {
                // Skip IRISLOOM but keep uploaded image
                setPhase('upload');
                setIrisImageUrl('');
                setCropImages([]);
                setImgTitle(''); setImgFile(null); setImgPreview(null);
                setImgEthnicId(''); setImgDescription('');
                setImgAuthenticity(['unverified']); setCustomTags([]);
                setSelectedGarments(new Set());
                setSelectedProvince(''); setSelectedCity('');
              }}
            />
          </div>
        ) : phase === 'upload' ? (
          /* ===== IMAGE UPLOAD PHASE: big drop zone ===== */
          <div className="flex flex-col items-center justify-center py-10 px-6" onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
            {/* 上传中：转圈 */}
            {uploading ? (
              <div className="w-full aspect-[16/10] rounded-xl border-2 border-iris-primary/30 bg-iris-primary/5 flex flex-col items-center justify-center gap-4">
                <svg className="animate-spin" width="40" height="40" viewBox="0 0 40 40">
                  <circle cx="20" cy="20" r="16" fill="none" stroke="#c8a96e" strokeWidth="3" strokeDasharray="70 36" strokeLinecap="round" />
                </svg>
                <p className="text-iris-dark-brown/50 text-xs tracking-wide">上传中…</p>
              </div>
            ) : (
              <div
                onClick={() => !uploadedUrl && fileInputRef.current?.click()}
                className={`w-full aspect-[16/10] rounded-xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all ${
                  isDragging
                    ? 'border-iris-primary bg-iris-primary/10'
                    : imgPreview
                      ? 'border-transparent bg-iris-secondary/10 p-2'
                      : 'border-iris-secondary/40 hover:border-iris-primary/60 hover:bg-iris-primary/[0.04]'
                }`}
              >
                {imgPreview ? (
                  <img src={imgPreview} className="max-w-full max-h-full object-contain rounded-lg" alt="预览" />
                ) : (
                  <>
                    <ImageIcon size={56} className="text-iris-dark-brown/15 mb-4" />
                    <p className="text-iris-dark-brown/70 text-sm font-medium mb-1.5">{isMobile ? '点此从相册选图' : '拖拽图片到此处'}</p>
                    <p className="text-iris-dark-brown/30 text-xs">{isMobile ? '微信里请选「从相册选择」' : '或点击上传 / Ctrl+V 粘贴'}</p>
                  </>
                )}
              </div>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />

            {imgFile && !uploading && (
              <p className="text-iris-dark-brown/40 text-xs mt-2.5 truncate max-w-[280px]">{imgFile.name}</p>
            )}
            {result && result.includes('失败') && lastFileRef.current && (
              <button
                type="button"
                onClick={() => lastFileRef.current && processFile(lastFileRef.current)}
                className="mt-4 px-4 py-2.5 text-sm font-bold text-white bg-iris-primary rounded-lg"
              >
                重新上传
              </button>
            )}
          </div>
        ) : (
          /* ===== IMAGE FORM PHASE ===== */
          <div className="p-5 flex flex-col lg:flex-row gap-5">
            {/* ===== 左列：基本信息 ===== */}
            <div className="flex-1 min-w-0 space-y-3.5">
              {/* Uploaded image thumbnail + back to upload */}
              {imgPreview && (
                <div className="flex items-center gap-3 bg-iris-secondary/10 border border-iris-secondary/20 rounded-lg px-3 py-2">
                  <img src={imgPreview} className="w-12 h-12 object-cover rounded border border-iris-secondary/30" alt="" />
                  <div className="flex-1 min-w-0">
                    <p className="text-iris-dark-brown text-xs truncate">{imgFile?.name || '已选择图片'}</p>
                    <button
                      onClick={() => setPhase('upload')}
                      className="text-iris-dark-brown/40 hover:text-iris-primary text-[11px] transition-colors"
                    >
                      ← 更换图片
                    </button>
                  </div>
                </div>
              )}

              {/* Title */}
              <div>
                <label className="block text-iris-dark-brown/50 text-xs font-medium mb-1.5">
                  图片标题 <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={imgTitle}
                  onChange={e => setImgTitle(e.target.value)}
                  placeholder="如：拉萨妇女节日邦典"
                  className="w-full bg-white border border-iris-secondary/30 rounded-lg px-4 py-2.5 text-iris-dark-brown text-sm outline-none focus:border-iris-primary/50 transition-colors"
                />
              </div>

              {/* Ethnic group */}
              <div>
                <label className="block text-iris-dark-brown/50 text-xs font-medium mb-1.5">
                  民族归属
                </label>
                <select
                  value={imgEthnicId}
                  onChange={e => setImgEthnicId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full bg-white border border-iris-secondary/30 rounded-lg px-4 py-2.5 text-iris-dark-brown text-sm outline-none focus:border-iris-primary/50 transition-colors"
                >
                  <option value="" className="bg-[#fcf9f4]">-- 不指定 --</option>
                  {ETHNIC_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value} className="bg-[#fcf9f4]">{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* Region cascade (province → city → district) */}
              <div>
                <label className="block text-iris-dark-brown/50 text-xs font-medium mb-1.5">
                  <MapPin size={12} className="inline mr-1" /> 地区归属
                </label>
                {/* Fuzzy search input */}
                <div className="relative mb-2">
                  <input
                    type="text"
                    value={regionSearch}
                    onChange={e => handleRegionSearch(e.target.value)}
                    onFocus={() => { if (regionSearchResults.length > 0) setShowRegionDropdown(true); }}
                    onBlur={() => setTimeout(() => setShowRegionDropdown(false), 200)}
                    placeholder="直接输入搜索（模糊匹配）..."
                    className="w-full bg-white border border-iris-secondary/30 rounded-lg px-3 py-2 text-iris-dark-brown text-xs outline-none focus:border-iris-primary/50 transition-colors placeholder:text-iris-dark-brown/30"
                  />
                  {showRegionDropdown && regionSearchResults.length > 0 && (
                    <div className="absolute top-full left-0 right-0 z-50 mt-0.5 max-h-44 overflow-y-auto bg-[#fcf9f4] border border-iris-secondary/30 rounded-lg shadow-xl">
                      {regionSearchResults.map(r => (
                        <div
                          key={r.id}
                          onMouseDown={() => selectFuzzyRegion(r.id, r.level)}
                          className="px-3 py-1.5 cursor-pointer hover:bg-iris-secondary/20 text-iris-dark-brown text-xs border-b border-iris-secondary/10 last:border-0"
                        >
                          <span>{r.name}</span>
                          <span className="text-iris-dark-brown/40 ml-2 text-[10px]">{r.path} · {r.level === 1 ? '省' : r.level === 2 ? '市' : '区/县'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {showRegionDropdown && regionSearch.length >= 1 && regionSearchResults.length === 0 && (
                    <div className="absolute top-full left-0 right-0 z-50 mt-0.5 bg-[#fcf9f4] border border-iris-secondary/30 rounded-lg shadow-xl px-3 py-2 text-iris-dark-brown/40 text-xs text-center">
                      无匹配结果
                    </div>
                  )}
                </div>
                {/* 3-level cascade selects */}
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={selectedProvince}
                    onChange={e => { setSelectedProvince(e.target.value ? Number(e.target.value) : ''); setSelectedCity(''); setSelectedDistrict(''); }}
                    className="bg-white border border-iris-secondary/30 rounded-lg px-2 py-2 text-iris-dark-brown text-xs outline-none focus:border-iris-primary/50 transition-colors"
                  >
                    <option value="" className="bg-[#fcf9f4]">省/自治区</option>
                    {provinces.map(p => (
                      <option key={p.region_id} value={p.region_id} className="bg-[#fcf9f4]">{p.region_name}</option>
                    ))}
                  </select>
                  <select
                    value={selectedCity}
                    onChange={e => { setSelectedCity(e.target.value ? Number(e.target.value) : ''); setSelectedDistrict(''); }}
                    disabled={!selectedProvince}
                    className="bg-white border border-iris-secondary/30 rounded-lg px-2 py-2 text-iris-dark-brown text-xs outline-none focus:border-iris-primary/50 transition-colors disabled:opacity-40"
                  >
                    <option value="" className="bg-[#fcf9f4]">市/州</option>
                    {cities.map(c => (
                      <option key={c.region_id} value={c.region_id} className="bg-[#fcf9f4]">{c.region_name}</option>
                    ))}
                  </select>
                  <select
                    value={selectedDistrict}
                    onChange={e => setSelectedDistrict(e.target.value ? Number(e.target.value) : '')}
                    disabled={!selectedCity}
                    className="bg-white border border-iris-secondary/30 rounded-lg px-2 py-2 text-iris-dark-brown text-xs outline-none focus:border-iris-primary/50 transition-colors disabled:opacity-40"
                  >
                    <option value="" className="bg-[#fcf9f4]">区/县</option>
                    {districts.map(d => (
                      <option key={d.region_id} value={d.region_id} className="bg-[#fcf9f4]">{d.region_name}</option>
                    ))}
                  </select>
                </div>
                {regions.length === 0 && (
                  <p className="text-[11px] text-yellow-500/70 mt-1">无法加载地区数据（检查网络连接）</p>
                )}
              </div>
            </div>

            {/* ===== 右列：标签 + 描述 + 提交 ===== */}
            <div className="flex-1 min-w-0 space-y-3.5">
              {/* Garment types - multi-select chips */}
              <div>
                <label className="block text-iris-dark-brown/50 text-xs font-medium mb-1.5">
                  <Tag size={12} className="inline mr-1" /> 服装类型（可多选）
                </label>
                {garmentTypes.length === 0 ? (
                  <p className="text-[11px] text-yellow-500/70">加载中...</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {garmentTypes.map(gt => {
                      const isSelected = selectedGarments.has(gt.garment_type_id);
                      return (
                        <button
                          key={gt.garment_type_id}
                          type="button"
                          onClick={() => toggleGarment(gt.garment_type_id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                            isSelected
                              ? 'bg-iris-primary/20 text-iris-primary border border-iris-primary/40'
                              : 'bg-iris-secondary/10 text-iris-dark-brown/60 border border-iris-secondary/30 hover:border-iris-primary/40 hover:text-iris-dark-brown'
                          }`}
                        >
                          {gt.garment_name}
                          {isSelected && <span className="ml-1 text-[10px]">&times;</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="text-[11px] text-iris-dark-brown/30 mt-1">点击选择该图片涉及的服饰类型</p>
              </div>

              {/* Authenticity tag — multi-select chips + custom tag */}
              <div>
                <label className="block text-iris-dark-brown/50 text-xs font-medium mb-1.5">
                  场景 / 鉴定标记
                </label>
                <div className="flex flex-wrap gap-2 items-center">
                  {AUTHENTICITY_OPTIONS.map(opt => {
                    const isSelected = imgAuthenticity.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        onClick={() => {
                          setImgAuthenticity(prev => {
                            const has = prev.includes(opt.value);
                            let next: string[];
                            if (has) {
                              next = prev.filter(t => t !== opt.value);
                              if (next.length === 0) next = ['unverified'];
                            } else {
                              next = prev.filter(t => t !== 'unverified');
                              next.push(opt.value);
                            }
                            return next;
                          });
                        }}
                        className={`px-3 py-1.5 text-[11px] font-medium border rounded-lg transition-all ${
                          isSelected
                            ? 'bg-iris-primary text-white border-iris-primary'
                            : 'bg-iris-secondary/10 text-iris-dark-brown/60 border border-iris-secondary/30 hover:border-iris-primary/40'
                        }`}
                        title={opt.desc}
                      >
                        {opt.label}
                      </button>
                    );
                  })}

                  {/* Custom tags display */}
                  {customTags.map((tag, idx) => (
                    <span
                      key={`custom-${idx}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium bg-iris-brand-light/30 text-iris-brand border border-iris-brand-light rounded-lg"
                    >
                      {tag}
                      <button
                        onClick={() => setCustomTags(prev => prev.filter((_, i) => i !== idx))}
                        className="hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={11} />
                      </button>
                    </span>
                  ))}

                  {/* "+" button to toggle custom tag input */}
                  <button
                    onClick={() => setShowCustomTagInput(prev => !prev)}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-dashed border-iris-dark-brown/25 text-iris-dark-brown/40 hover:text-iris-primary hover:border-iris-primary/50 transition-colors"
                    title="添加自定义标签"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                {/* Inline custom tag input */}
                {showCustomTagInput && (
                  <div className="flex items-center gap-2 mt-2">
                    <input
                      type="text"
                      value={customTagInput}
                      onChange={e => setCustomTagInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && customTagInput.trim()) {
                          setCustomTags(prev => [...prev, customTagInput.trim()]);
                          setCustomTagInput('');
                        }
                        if (e.key === 'Escape') {
                          setShowCustomTagInput(false);
                          setCustomTagInput('');
                        }
                      }}
                      placeholder="输入自定义标签，按 Enter 添加"
                      className="flex-1 bg-white border border-iris-secondary/30 rounded-lg px-3 py-1.5 text-iris-dark-brown text-xs outline-none focus:border-iris-primary/50 transition-colors placeholder:text-iris-dark-brown/30"
                      autoFocus
                    />
                    <button
                      onClick={() => {
                        if (customTagInput.trim()) {
                          setCustomTags(prev => [...prev, customTagInput.trim()]);
                          setCustomTagInput('');
                        }
                      }}
                      disabled={!customTagInput.trim()}
                      className="px-3 py-1.5 text-xs font-medium bg-iris-primary text-white rounded-lg hover:bg-iris-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      添加
                    </button>
                    <button
                      onClick={() => { setShowCustomTagInput(false); setCustomTagInput(''); }}
                      className="px-3 py-1.5 text-xs text-iris-dark-brown/40 hover:text-iris-dark-brown transition-colors"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>

              {/* Description */}
              <div>
                <label className="block text-iris-dark-brown/50 text-xs font-medium mb-1.5">
                  <FileText size={12} className="inline mr-1" /> 描述
                </label>
                <textarea
                  value={imgDescription}
                  onChange={e => setImgDescription(e.target.value)}
                  placeholder="补充说明：来源、年代、背景故事等..."
                  rows={3}
                  className="w-full bg-white border border-iris-secondary/30 rounded-lg px-4 py-2.5 text-iris-dark-brown text-sm outline-none focus:border-iris-primary/50 transition-colors resize-none"
                />
              </div>

              {/* Result message */}
              {result && (
                <div className={`text-sm px-4 py-2.5 rounded-lg ${
                  result.includes('失败') || result.includes('请先') || result.includes('请填写')
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}>
                  {result}
                </div>
              )}

              {/* Submit button */}
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="w-full py-3 bg-iris-primary hover:bg-iris-primary/90 text-white font-bold text-sm rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? '提交中...' : '提交数据'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
