import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Upload, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { supabase, supabaseAdminInsert, supabaseAdminPatch, supabaseAdminDelete } from '@/src/lib/supabase';
import { useAuth } from '@/src/contexts/AuthContext';
import type { StripeEntry } from '@/src/types';

interface SubmissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Auto-filled data
  imageSrc: string | null;        // 摄影图
  closeupSrc: string;             // 特写图
  stripes: StripeEntry[];         // 色卡数据
  paletteTitle: string;
  // Crop coordinates (percentage 0-100)
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  // Volunteer mode: existing image_id to PATCH instead of creating new submission
  volunteerImageId?: number | null;
  onSuccess?: () => void;
}

interface FormData {
  title: string;
  description: string;
  ethnic_id: string;
  region_id: string;
  garment_type_ids: number[];
  authenticity_tags: string[];
}

interface RegionNode {
  region_id: number;
  region_name: string;
  children: RegionNode[];
}

const AUTHENTICITY_OPTIONS = [
  { value: 'unverified', label: '未鉴定' },
  { value: 'authentic', label: '正宗传统' },
  { value: 'artifact', label: '文物/馆藏' },
  { value: 'modern', label: '现代复刻' },
  { value: 'daily_wear', label: '常服' },
  { value: 'formal_wear', label: '礼服' },
  { value: 'stage', label: '舞台/表演' },
  { value: 'travel_photo', label: '旅拍写真' },
  { value: 'exhibition', label: '博物馆展陈' },
  { value: 'publication', label: '出版物' },
  { value: 'film_tv', label: '影视剧照' },
  { value: 'fashion', label: '时装走秀' },
];

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const SubmissionModal: React.FC<SubmissionModalProps> = ({
  isOpen,
  onClose,
  imageSrc,
  closeupSrc,
  stripes,
  paletteTitle,
  cropX,
  cropY,
  cropW,
  cropH,
  volunteerImageId,
  onSuccess,
}) => {
  const { user } = useAuth();
  const [ethnicGroups, setEthnicGroups] = useState<{ ethnic_id: number; ethnic_name: string }[]>([]);
  const [regionTree, setRegionTree] = useState<RegionNode[]>([]);
  const [allRegions, setAllRegions] = useState<{ region_id: number; region_name: string; parent_region_id: number | null }[]>([]);
  const [garmentTypes, setGarmentTypes] = useState<{ garment_type_id: number; garment_name: string }[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Region cascade state
  const [selectedProvince, setSelectedProvince] = useState<string>('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedCounty, setSelectedCounty] = useState<string>('');
  const [regionQuery, setRegionQuery] = useState('');
  const [showRegionSearch, setShowRegionSearch] = useState(false);

  const [form, setForm] = useState<FormData>({
    title: paletteTitle || '',
    description: '',
    ethnic_id: '',
    region_id: '',
    garment_type_ids: [],
    authenticity_tags: ['unverified'],
  });

  // Fetch lookup data
  useEffect(() => {
    if (!isOpen) return;
    Promise.all([
      supabase.from('ethnic_groups').select('ethnic_id, ethnic_name').order('ethnic_id'),
      supabase.from('regions').select('region_id, region_name, parent_region_id').order('region_id'),
      supabase.from('garment_types').select('garment_type_id, garment_name').order('garment_type_id'),
    ]).then(([ethnicRes, regionRes, garmentRes]) => {
      if (ethnicRes.data) setEthnicGroups(ethnicRes.data);
      if (regionRes.data) {
        setAllRegions(regionRes.data);
        // Build tree: province (parent=null) -> city -> county
        const tree: RegionNode[] = [];
        const byId = new Map<number, RegionNode>();
        regionRes.data.forEach((r: any) => {
          byId.set(r.region_id, { region_id: r.region_id, region_name: r.region_name, children: [] });
        });
        regionRes.data.forEach((r: any) => {
          const node = byId.get(r.region_id)!;
          if (r.parent_region_id == null) {
            tree.push(node);
          } else {
            const parent = byId.get(r.parent_region_id);
            if (parent) parent.children.push(node);
          }
        });
        setRegionTree(tree);
      }
      if (garmentRes.data) {
        // Sort: 其他服饰 always last
        const sorted = [...garmentRes.data].sort((a, b) => {
          if (a.garment_name === '其他服饰') return 1;
          if (b.garment_name === '其他服饰') return -1;
          return a.garment_type_id - b.garment_type_id;
        });
        setGarmentTypes(sorted);
      }
    });
  }, [isOpen]);

  // Fetch user roles
  useEffect(() => {
    if (!isOpen || !user) return;
    resolveUserId(user).then(dbUserId => {
      supabase
        .from('user_roles')
        .select('roles(role_name)')
        .eq('user_id', dbUserId)
        .then(({ data }) => {
          if (data) {
            const roles = data.map((r: any) => r.roles?.role_name).filter(Boolean);
            setUserRoles(roles);
          }
        });
    });
  }, [isOpen, user]);

  // Reset form when opening
  useEffect(() => {
    if (isOpen) {
      setForm({
        title: paletteTitle || '',
        description: '',
        ethnic_id: '',
        region_id: '',
        garment_type_ids: [],
        authenticity_tags: ['unverified'],
      });
      setSelectedProvince('');
      setSelectedCity('');
      setSelectedCounty('');
      setRegionQuery('');
      setResult(null);
    }
  }, [isOpen, paletteTitle]);

  const isAdmin = userRoles.includes('admin');
  const isExpert = userRoles.includes('expert');
  const canAutoApprove = isAdmin || isExpert;

  // Build cascade options
  const provinces = useMemo(() => regionTree, [regionTree]);
  const cities = useMemo(() => {
    const p = provinces.find(p => String(p.region_id) === selectedProvince);
    return p?.children || [];
  }, [provinces, selectedProvince]);
  const counties = useMemo(() => {
    const c = cities.find(c => String(c.region_id) === selectedCity);
    return c?.children || [];
  }, [cities, selectedCity]);

  // Fuzzy search results
  const fuzzyResults = useMemo(() => {
    if (!regionQuery.trim()) return [];
    const q = regionQuery.trim().toLowerCase();
    return allRegions.filter(r => r.region_name.toLowerCase().includes(q)).slice(0, 10);
  }, [regionQuery, allRegions]);

  const handleToggleGarment = (id: number) => {
    setForm(prev => ({
      ...prev,
      garment_type_ids: prev.garment_type_ids.includes(id)
        ? prev.garment_type_ids.filter(g => g !== id)
        : [...prev.garment_type_ids, id],
    }));
  };

  const handleToggleAuthenticity = (value: string) => {
    setForm(prev => {
      const has = prev.authenticity_tags.includes(value);
      let next: string[];
      if (has) {
        next = prev.authenticity_tags.filter(t => t !== value);
        if (next.length === 0) next = ['unverified'];
      } else {
        // Remove 'unverified' if selecting something else
        next = prev.authenticity_tags.filter(t => t !== 'unverified');
        next.push(value);
      }
      return { ...prev, authenticity_tags: next };
    });
  };

  const handleSelectFuzzyRegion = (region: { region_id: number; region_name: string; parent_region_id: number | null }) => {
    // Walk up the tree to find province and city
    let provinceId = '';
    let cityId = '';
    let countyId = String(region.region_id);

    if (region.parent_region_id == null) {
      provinceId = String(region.region_id);
      cityId = '';
      countyId = '';
    } else {
      const parent = allRegions.find(r => r.region_id === region.parent_region_id);
      if (parent) {
        if (parent.parent_region_id == null) {
          provinceId = String(parent.region_id);
          cityId = String(region.region_id);
          countyId = '';
        } else {
          const grandparent = allRegions.find(r => r.region_id === parent.parent_region_id);
          if (grandparent) {
            provinceId = String(grandparent.region_id);
            cityId = String(parent.region_id);
            countyId = String(region.region_id);
          } else {
            cityId = String(parent.region_id);
            countyId = String(region.region_id);
          }
        }
      }
    }

    setSelectedProvince(provinceId);
    setSelectedCity(cityId);
    setSelectedCounty(countyId);
    setForm(prev => ({ ...prev, region_id: String(region.region_id) }));
    setRegionQuery(region.region_name);
    setShowRegionSearch(false);
  };

  // Helper: upload base64 data URL to Supabase Storage
  async function uploadDataUrlToStorage(dataUrl: string, filename: string): Promise<string> {
    if (!dataUrl.startsWith('data:')) return dataUrl; // already a URL
    const base64 = dataUrl.split(',')[1];
    const mime = dataUrl.match(/data:([^;]+);/)?.[1] || 'image/jpeg';
    const blob = await fetch(dataUrl).then(r => r.blob());

    const path = `submissions/${Date.now()}_${filename}`;
    const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/images/${path}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
        'apikey': ANON_KEY || '',
        'Content-Type': mime,
        'x-upsert': 'true',
      },
      body: blob,
    });

    if (!uploadRes.ok) {
      const err = await uploadRes.json().catch(() => ({}));
      throw new Error(`Storage upload failed: ${err.message || uploadRes.status}`);
    }

    return `${SUPABASE_URL}/storage/v1/object/public/images/${path}`;
  }

  const handleSubmit = async () => {
    if (!user) {
      setResult({ type: 'error', message: '请先登录' });
      return;
    }
    if (!form.title.trim()) {
      setResult({ type: 'error', message: '请填写标题' });
      return;
    }
    if (stripes.length === 0) {
      setResult({ type: 'error', message: '色卡为空，请先提取色彩' });
      return;
    }

    setLoading(true);
    try {
      const dbUserId = await resolveUserId(user);

      // Resolve effective region_id: county > city > province
      const effectiveRegionId = selectedCounty || selectedCity || selectedProvince;

      // Upload base64 images to storage if needed
      let finalImageUrl = imageSrc;
      let finalCloseupUrl = closeupSrc;
      if (finalImageUrl && finalImageUrl.startsWith('data:')) {
        finalImageUrl = await uploadDataUrlToStorage(finalImageUrl, 'image.jpg');
      }
      if (finalCloseupUrl && finalCloseupUrl.startsWith('data:')) {
        finalCloseupUrl = await uploadDataUrlToStorage(finalCloseupUrl, 'closeup.jpg');
      }

      // Convert authenticity_tags array to comma-separated string
      const authenticityTagStr = form.authenticity_tags.join(',');

      // Volunteer mode: just PATCH existing image
      if (volunteerImageId) {
        await supabaseAdminPatch('images', { column: 'image_id', value: volunteerImageId }, {
          title: form.title.trim(),
          description: form.description.trim() || null,
          ethnic_id: form.ethnic_id ? parseInt(form.ethnic_id) : null,
          region_id: effectiveRegionId ? parseInt(effectiveRegionId) : null,
          authenticity_tag: authenticityTagStr,
          stripes_data: stripes,
          crop_x: cropX,
          crop_y: cropY,
          crop_w: cropW,
          crop_h: cropH,
        });

        // Update garment associations
        if (form.garment_type_ids.length > 0) {
          await supabaseAdminDelete('image_garments', { column: 'image_id', value: volunteerImageId });
          for (const gtId of form.garment_type_ids) {
            await supabaseAdminInsert('image_garments', {
              image_id: volunteerImageId,
              garment_type_id: gtId,
            });
          }
        }

        setResult({ type: 'success', message: '色卡已成功保存至原图像！' });
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1200);
        return;
      }

      // Normal submission flow
      if (canAutoApprove) {
        // Admin/Expert: directly insert into images table
        const inserted = await supabaseAdminInsert('images', {
          user_id: dbUserId,
          image_url: finalImageUrl,
          thumbnail_url: finalImageUrl,
          title: form.title.trim(),
          description: form.description.trim() || null,
          ethnic_id: form.ethnic_id ? parseInt(form.ethnic_id) : null,
          region_id: effectiveRegionId ? parseInt(effectiveRegionId) : null,
          authenticity_tag: authenticityTagStr,
          stripes_data: stripes,
          view_count: 0,
          crop_x: cropX,
          crop_y: cropY,
          crop_w: cropW,
          crop_h: cropH,
        });

        const newImageId = inserted?.[0]?.image_id;
        if (newImageId && form.garment_type_ids.length > 0) {
          for (const gtId of form.garment_type_ids) {
            await supabaseAdminInsert('image_garments', {
              image_id: newImageId,
              garment_type_id: gtId,
            });
          }
        }

        setResult({ type: 'success', message: '已直接上架！感谢你的贡献。' });
      } else {
        // Regular user: insert into image_submissions for review
        await supabaseAdminInsert('image_submissions', {
          submitter_id: dbUserId,
          image_url: finalImageUrl,
          thumbnail_url: finalImageUrl,
          closeup_url: finalCloseupUrl,
          title: form.title.trim(),
          description: form.description.trim() || null,
          ethnic_id: form.ethnic_id ? parseInt(form.ethnic_id) : null,
          region_id: effectiveRegionId ? parseInt(effectiveRegionId) : null,
          authenticity_tag: authenticityTagStr,
          stripes_data: stripes,
          garment_type_ids: form.garment_type_ids.length > 0 ? form.garment_type_ids : null,
          status: 'pending',
          crop_x: cropX,
          crop_y: cropY,
          crop_w: cropW,
          crop_h: cropH,
        });

        setResult({ type: 'success', message: '提交成功！管理员审核通过后将上架。' });
      }

      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 1500);
    } catch (err: any) {
      console.error('Submit error:', err);
      setResult({ type: 'error', message: err.message || '提交失败，请重试' });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] bg-iris-dark-brown/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className="bg-[#FDFBF7] w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-iris-secondary/20"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="sticky top-0 bg-[#FDFBF7] border-b border-iris-secondary/15 px-6 py-4 flex items-center justify-between z-10">
              <div>
                <h2 className="text-lg font-serif font-bold text-iris-dark-brown">
                  {volunteerImageId ? '保存色卡至原图' : '提交色卡资源'}
                </h2>
                <p className="text-[11px] text-iris-dark-brown/40 mt-0.5">
                  {canAutoApprove
                    ? '管理员/专家身份 — 提交后将直接上架'
                    : '提交后需经管理员审核通过方可上架'}
                </p>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 flex items-center justify-center text-iris-dark-brown/30 hover:text-iris-dark-brown transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Image Preview Row */}
              {!volunteerImageId && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-bold text-iris-dark-brown/40 uppercase tracking-wider">摄影图</span>
                    <div className="aspect-square bg-stone-100 border border-iris-secondary/15 overflow-hidden">
                      {imageSrc ? (
                        <img src={imageSrc} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-iris-dark-brown/20 text-xs">无</div>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-bold text-iris-dark-brown/40 uppercase tracking-wider">特写图</span>
                    <div className="aspect-square bg-stone-50 border border-iris-secondary/15 overflow-hidden">
                      {closeupSrc ? (
                        <img src={closeupSrc} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-iris-dark-brown/20 text-xs">无</div>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-bold text-iris-dark-brown/40 uppercase tracking-wider">色卡预览</span>
                    <div className="aspect-square bg-stone-50 border border-iris-secondary/15 overflow-hidden flex flex-col">
                      {stripes.length > 0 ? (
                        stripes.map((s, i) => (
                          <div
                            key={i}
                            style={{
                              height: `${s.ratio}%`,
                              backgroundColor: `rgb(${s.r},${s.g},${s.b})`,
                            }}
                            className="w-full"
                          />
                        ))
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-iris-dark-brown/20 text-xs">空</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Form Fields */}
              <div className="space-y-4">
                {/* Title */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-iris-dark-brown uppercase tracking-wider">
                    标题 <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="为这幅作品命名..."
                    className="w-full px-3 py-2 bg-stone-50 border border-iris-secondary/15 text-sm focus:outline-none focus:border-iris-primary/40 transition-all"
                  />
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-iris-dark-brown uppercase tracking-wider">描述</label>
                  <textarea
                    value={form.description}
                    onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="补充背景信息、拍摄地点、服饰特征等..."
                    rows={3}
                    className="w-full px-3 py-2 bg-stone-50 border border-iris-secondary/15 text-sm focus:outline-none focus:border-iris-primary/40 transition-all resize-none"
                  />
                </div>

                {/* Ethnic & Region */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-iris-dark-brown uppercase tracking-wider">民族</label>
                    <select
                      value={form.ethnic_id}
                      onChange={e => setForm(prev => ({ ...prev, ethnic_id: e.target.value }))}
                      className="w-full px-3 py-2 bg-stone-50 border border-iris-secondary/15 text-sm focus:outline-none focus:border-iris-primary/40"
                    >
                      <option value="">-- 选择民族 --</option>
                      {ethnicGroups.map(eg => (
                        <option key={eg.ethnic_id} value={eg.ethnic_id}>{eg.ethnic_name}</option>
                      ))}
                    </select>
                  </div>

                  {/* Region: Fuzzy search + 3-level cascade */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-iris-dark-brown uppercase tracking-wider">地区</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={regionQuery}
                        onChange={e => {
                          setRegionQuery(e.target.value);
                          setShowRegionSearch(true);
                        }}
                        onFocus={() => setShowRegionSearch(true)}
                        placeholder="输入地区名称模糊搜索..."
                        className="w-full px-3 py-2 bg-stone-50 border border-iris-secondary/15 text-sm focus:outline-none focus:border-iris-primary/40"
                      />
                      {showRegionSearch && fuzzyResults.length > 0 && (
                        <div className="absolute z-20 w-full bg-white border border-iris-secondary/10 shadow-lg max-h-40 overflow-y-auto mt-0.5">
                          {fuzzyResults.map(r => (
                            <button
                              key={r.region_id}
                              onClick={() => handleSelectFuzzyRegion(r)}
                              className="w-full text-left px-3 py-2 text-sm hover:bg-stone-50 transition-colors"
                            >
                              {r.region_name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 3-level cascade dropdowns */}
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={selectedProvince}
                        onChange={e => {
                          setSelectedProvince(e.target.value);
                          setSelectedCity('');
                          setSelectedCounty('');
                          setForm(prev => ({ ...prev, region_id: e.target.value }));
                          const p = provinces.find(p => String(p.region_id) === e.target.value);
                          setRegionQuery(p?.region_name || '');
                        }}
                        className="px-2 py-1.5 bg-stone-50 border border-iris-secondary/15 text-xs focus:outline-none focus:border-iris-primary/40"
                      >
                        <option value="">省/自治区</option>
                        {provinces.map(p => (
                          <option key={p.region_id} value={p.region_id}>{p.region_name}</option>
                        ))}
                      </select>
                      <select
                        value={selectedCity}
                        onChange={e => {
                          setSelectedCity(e.target.value);
                          setSelectedCounty('');
                          setForm(prev => ({ ...prev, region_id: e.target.value || selectedProvince }));
                          const c = cities.find(c => String(c.region_id) === e.target.value);
                          if (c) setRegionQuery(c.region_name);
                        }}
                        disabled={!selectedProvince}
                        className="px-2 py-1.5 bg-stone-50 border border-iris-secondary/15 text-xs focus:outline-none focus:border-iris-primary/40 disabled:opacity-40"
                      >
                        <option value="">市/自治州</option>
                        {cities.map(c => (
                          <option key={c.region_id} value={c.region_id}>{c.region_name}</option>
                        ))}
                      </select>
                      <select
                        value={selectedCounty}
                        onChange={e => {
                          setSelectedCounty(e.target.value);
                          setForm(prev => ({ ...prev, region_id: e.target.value || selectedCity || selectedProvince }));
                          const c = counties.find(c => String(c.region_id) === e.target.value);
                          if (c) setRegionQuery(c.region_name);
                        }}
                        disabled={!selectedCity}
                        className="px-2 py-1.5 bg-stone-50 border border-iris-secondary/15 text-xs focus:outline-none focus:border-iris-primary/40 disabled:opacity-40"
                      >
                        <option value="">区/县</option>
                        {counties.map(c => (
                          <option key={c.region_id} value={c.region_id}>{c.region_name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Garment Types — Chip style */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-iris-dark-brown uppercase tracking-wider">服饰类型</label>
                  <div className="flex flex-wrap gap-2">
                    {garmentTypes.map(gt => (
                      <button
                        key={gt.garment_type_id}
                        onClick={() => handleToggleGarment(gt.garment_type_id)}
                        className={`px-3 py-1.5 text-[11px] font-medium border transition-all ${
                          form.garment_type_ids.includes(gt.garment_type_id)
                            ? 'bg-iris-dark-brown text-white border-iris-dark-brown'
                            : 'bg-white text-iris-dark-brown/60 border-iris-secondary/10 hover:border-iris-primary/40'
                        }`}
                      >
                        {gt.garment_name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Authenticity Tag — Multi-select */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-iris-dark-brown uppercase tracking-wider">真实性标签</label>
                  <div className="flex flex-wrap gap-2">
                    {AUTHENTICITY_OPTIONS.map(opt => (
                      <button
                        key={opt.value}
                        onClick={() => handleToggleAuthenticity(opt.value)}
                        className={`px-3 py-1.5 text-[11px] font-medium border transition-all ${
                          form.authenticity_tags.includes(opt.value)
                            ? 'bg-iris-primary text-white border-iris-primary'
                            : 'bg-white text-iris-dark-brown/60 border-iris-secondary/10 hover:border-iris-primary/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Result Message */}
              {result && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex items-center gap-2 px-4 py-3 text-sm ${
                    result.type === 'success'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {result.type === 'success' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                  {result.message}
                </motion.div>
              )}

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={onClose}
                  className="px-5 py-2 text-xs font-bold tracking-widest uppercase text-iris-dark-brown/40 hover:text-iris-dark-brown transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={loading}
                  className="px-6 py-2 bg-iris-dark-brown text-white text-xs font-bold tracking-widest uppercase hover:bg-iris-dark-brown/90 disabled:opacity-50 transition-all flex items-center gap-2"
                >
                  {loading && <Loader2 size={14} className="animate-spin" />}
                  {volunteerImageId ? '保存色卡' : canAutoApprove ? '直接上架' : '提交审核'}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Helper: resolve auth user to DB user_id
async function resolveUserId(authUser: { id: string; email?: string; user_metadata?: Record<string, any> }): Promise<number> {
  const email = authUser.email;
  const meta = authUser.user_metadata || {};
  const displayName = meta.display_name || meta.full_name || email?.split('@')[0] || 'user';

  if (email) {
    const { data: existing } = await supabase.from('users').select('user_id').eq('email', email).maybeSingle();
    if (existing) return existing.user_id;
  }

  const safeUsername = `user_${authUser.id.substring(0, 8)}_${Math.random().toString(36).substring(2, 6)}`;
  const safeEmail = email || `${authUser.id.substring(0, 8)}@irisvista.local`;

  const { data: inserted } = await supabase.from('users').insert({
    username: safeUsername,
    email: safeEmail,
    display_name: displayName,
  }).select('user_id');

  if (!inserted || inserted.length === 0) throw new Error('无法关联用户账户');
  return inserted[0].user_id;
}
