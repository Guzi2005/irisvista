/**
 * IrisVista 数据模型类型定义
 * v3 — 对齐 schema.sql v3
 */

export interface Color {
  color_id: number;
  hex_code: string;
  color_name: string;
  native_name_tib?: string;
  native_name_yi?: string;
  ethnic_id?: number;
  // RGB/HSL 从 hex_code 前端实时计算，不再存储冗余字段
}

// 色带数据 — 存储在 images.stripes_data (JSONB)
export interface StripeEntry {
  r: number;
  g: number;
  b: number;
  ratio: number;   // 占比 (1-100)
  name: string;    // 匹配到的中文色名
}

// 裁切区域 — 相对原图的百分比坐标 (0-100)
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// 兼容旧版 ColorStripe（逐步淘汰）
export interface ColorStripe {
  stripe_id: number;
  image_id: number;
  color_id: number;
  band_index: number;
  sort_order: number;
  height_percent: number;
  colors?: Color;
}

export interface ImageRecord {
  image_id: number;
  parent_id?: number;
  user_id?: number;
  image_url: string;
  thumbnail_url?: string;
  title?: string;
  description?: string;
  ethnic_id?: number;
  region_id?: number;
  authenticity_tag: string; // comma-separated multi-values: 'authentic,artifact'
  view_count: number;
  uploaded_at: string;
  stripes_data?: StripeEntry[];  // JSONB — 取代 color_stripes 表
  color_stripes?: ColorStripe[]; // 旧字段，逐步废弃
  crop_x?: number;   // 裁切区域百分比坐标
  crop_y?: number;
  crop_w?: number;
  crop_h?: number;
}

export interface Dye {
  dye_id: number;
  dye_name: string;
  dye_type: string;
  color_hex?: string;
  native_name_tib?: string;
  native_name_yi?: string;
  latin_name?: string;
  ethnic_id?: number;
  description?: string;
  craft_process?: string;
}

export interface ColorDyeMap {
  color_id: number;
  dye_id: number;
  notes?: string;
}

export interface EthnicGroup {
  ethnic_id: number;
  ethnic_name: string;
}

export interface Region {
  region_id: number;
  region_name: string;
  parent_region_id?: number;
  description?: string;
}

export interface GarmentType {
  garment_type_id: number;
  garment_name: string;
  pattern_type: string;
  description?: string;
}

export interface Comment {
  comment_id: number;
  image_id: number;
  user_id?: number | null;
  parent_critique_id?: number | null;
  content: string;
  authenticity_score?: number | null;
  likes_count: number;
  is_liked_by_me?: boolean;
  created_at: string;
  users?: { user_id: number; display_name: string; avatar_url?: string } | null;
  replies?: Comment[];
}

export interface Notification {
  notification_id: number;
  recipient_id: number;
  sender_id?: number | null;
  type: 'like' | 'reply' | 'system';
  critique_id?: number | null;
  image_id?: number | null;
  content_preview?: string | null;
  is_read: boolean;
  created_at: string;
  sender?: { display_name: string; avatar_url?: string } | null;
}
