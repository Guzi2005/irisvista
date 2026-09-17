import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { SectionTitle } from '@/src/components/SectionTitle';
import { supabase } from '@/src/lib/supabase';
import { useIsMobile } from '@/src/lib/useIsMobile';
import * as d3 from 'd3';

// ==================== Types ====================
interface ColorNode {
  id: string;
  type: 'color';
  data: {
    color_id: number;
    name: string;
    hex: string;
    nativeTib?: string;
    nativeYi?: string;
    nativeKor?: string;
    ethnic: string;
    description?: string;
  };
  group: number;
}

interface DyeNode {
  id: string;
  type: 'dye';
  data: {
    dye_id: number;
    name: string;
    type: string;
    colorHex?: string;
    nativeTib?: string;
    nativeYi?: string;
    nativeKor?: string;
    latin?: string;
    ethnic: string;
    desc?: string;
    craft?: string;
  };
  group: number;
}

type GraphNode = ColorNode | DyeNode;

interface LinkData {
  source: string;
  target: string;
  color: string;
}

// Fallback color type with optional native_kor
interface FallbackColor {
  color_id: number;
  name: string;
  hex: string;
  native_tib?: string | null;
  native_name_yi?: string | null;
  native_kor?: string | null;
  ethnic_id: number;
}

interface FallbackDye {
  dye_id: number;
  dye_name: string;
  dye_type: string;
  color_hex?: string | null;
  native_name_tib?: string | null;
  native_name_yi?: string | null;
  latin_name?: string | null;
  ethnic_id?: number | null;
  description?: string | null;
  craft_process?: string | null;
}

interface FallbackLink {
  color_id: number;
  dye_id: number;
}

const DYE_TYPE_COLORS: Record<string, string> = {
  plant: '#639922', mineral: '#378ADD', animal: '#EF9F27',
  gem: '#E86FBB', mixed: '#7F77DD', synthetic: '#888', lichen: '#8B7355', natural: '#A0A0A0'
};
const DYE_TYPE_LABELS: Record<string, string> = {
  plant: '植物', mineral: '矿物', animal: '动物',
  gem: '宝石', mixed: '套染', synthetic: '合成', lichen: '地衣', natural: '天然'
};

// Group: 0=tibetan, 1=yi, 2=korean, 3=shared
const GROUP_COLORS = ['#1a4f8a', '#b03020', '#2a6040', '#666'];
const GROUP_LABELS = ['藏族', '彝族', '朝鲜族', '共享'];

function hexToRgb(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

function luminance(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function textColorFor(hex: string) {
  return luminance(hex) > 0.45 ? '#1a1a1a' : '#ffffff';
}

// ==================== Fallback Data (merged from three nations) ====================
const FALLBACK_COLORS = [
  // Tibetan
  { color_id: 1, name: '茜草赭红', hex: '#9e2a2a', native_tib: 'མཚལ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 2, name: '紫胶深红', hex: '#7a1a1a', native_tib: 'རྒྱ་སྐེགས', native_name_yi: null, ethnic_id: 1 },
  { color_id: 3, name: '藏红花橙红', hex: '#c05028', native_tib: 'གུར་གུམ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 4, name: '赤土棕红', hex: '#7a3018', native_tib: 'ས་ཁྲག', native_name_yi: null, ethnic_id: 1 },
  { color_id: 5, name: '枣红紫红', hex: '#6a2838', native_tib: null, native_name_yi: null, ethnic_id: 1 },
  { color_id: 6, name: '蓝靛', hex: '#1a3a68', native_tib: 'སྔོ་མ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 7, name: '矿蓝', hex: '#2a4e6a', native_tib: null, native_name_yi: null, ethnic_id: 1 },
  { color_id: 8, name: '飞燕草紫蓝', hex: '#2e507a', native_tib: 'མེ་ཏོག་སྔོ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 9, name: '高山蓼青蓝', hex: '#1a2e50', native_tib: 'མེ་ཏོག་སྔལ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 10, name: '大黄深黄', hex: '#b87a10', native_tib: 'ཆུ་རྩི', native_name_yi: null, ethnic_id: 1 },
  { color_id: 11, name: '姜黄金黄', hex: '#d4a020', native_tib: 'གར་ཚ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 12, name: '小檗棕黄', hex: '#9a6a10', native_tib: 'ལྕང་མ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 13, name: '雄黄矿黄', hex: '#c88018', native_tib: 'ཀུ་སུ་མ་སེར', native_name_yi: null, ethnic_id: 1 },
  { color_id: 14, name: '高原草绿', hex: '#387048', native_tib: 'ཤོ་ཝང', native_name_yi: null, ethnic_id: 1 },
  { color_id: 15, name: '地衣苔绿', hex: '#2e5838', native_tib: 'བང་རྩེན', native_name_yi: null, ethnic_id: 1 },
  { color_id: 16, name: '翠草绿', hex: '#4a7850', native_tib: 'ཉ་ཆོལ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 17, name: '套染草绿', hex: '#3a6840', native_tib: null, native_name_yi: null, ethnic_id: 1 },
  { color_id: 18, name: '核桃皮黑', hex: '#2a1808', native_tib: 'སྟར་བུ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 19, name: '荞麦棕褐', hex: '#4a3020', native_tib: 'བྱི་རུ', native_name_yi: null, ethnic_id: 1 },
  { color_id: 20, name: '棕牦牛色', hex: '#5a3a28', native_tib: 'གཡག་སྨུག', native_name_yi: null, ethnic_id: 1 },
  { color_id: 21, name: '原毛白', hex: '#d8d0be', native_tib: 'བལ་དཀར', native_name_yi: null, ethnic_id: 1 },
  // Yi
  { color_id: 22, name: '茜草红', hex: '#a83020', native_tib: null, native_name_yi: 'ꋋꁱꀄ', ethnic_id: 2 },
  { color_id: 23, name: '苏木深红', hex: '#882018', native_tib: null, native_name_yi: 'ꃮꁱꀄ', ethnic_id: 2 },
  { color_id: 24, name: '朱砂红', hex: '#c04828', native_tib: null, native_name_yi: 'ꆿꀄ', ethnic_id: 2 },
  { color_id: 25, name: '红花橙红', hex: '#b84030', native_tib: null, native_name_yi: 'ꀉꀄ', ethnic_id: 2 },
  { color_id: 26, name: '靛黑', hex: '#101010', native_tib: null, native_name_yi: 'ꌠꌭꁰ', ethnic_id: 2 },
  { color_id: 27, name: '五倍子黑', hex: '#1a1008', native_tib: null, native_name_yi: 'ꋒꀕꁰ', ethnic_id: 2 },
  { color_id: 28, name: '核桃皮黑(彝)', hex: '#1e1208', native_tib: null, native_name_yi: 'ꌺꁷꁰ', ethnic_id: 2 },
  { color_id: 29, name: '锅烟黑', hex: '#0a0a0a', native_tib: null, native_name_yi: 'ꑊꀕꁰ', ethnic_id: 2 },
  { color_id: 30, name: '栎实黑', hex: '#1a1510', native_tib: null, native_name_yi: 'ꑸꁱꁰ', ethnic_id: 2 },
  { color_id: 31, name: '石黄矿黄', hex: '#c07818', native_tib: null, native_name_yi: 'ꀡꐖ', ethnic_id: 2 },
  { color_id: 32, name: '栀子黄', hex: '#d0a018', native_tib: null, native_name_yi: 'ꑸꆌꐖ', ethnic_id: 2 },
  { color_id: 33, name: '姜黄金橙', hex: '#b87018', native_tib: null, native_name_yi: 'ꋊꐖ', ethnic_id: 2 },
  { color_id: 34, name: '槐米黄', hex: '#988010', native_tib: null, native_name_yi: 'ꃤꅉꐖ', ethnic_id: 2 },
  { color_id: 35, name: '靛青蓝', hex: '#1a3868', native_tib: null, native_name_yi: 'ꌠꌭꀅ', ethnic_id: 2 },
  { color_id: 36, name: '紫草紫', hex: '#502858', native_tib: null, native_name_yi: 'ꀉꇭꁪ', ethnic_id: 2 },
  { color_id: 37, name: '板栗壳棕', hex: '#503820', native_tib: null, native_name_yi: 'ꌺꇬꃔ', ethnic_id: 2 },
  { color_id: 38, name: '小檗草绿', hex: '#386030', native_tib: null, native_name_yi: 'ꑌꐣꁪ', ethnic_id: 2 },
  { color_id: 39, name: '原毛白(彝)', hex: '#d8cda0', native_tib: null, native_name_yi: 'ꀃꁁꑊ', ethnic_id: 2 },
  // Korean
  { color_id: 40, name: '靛青', hex: '#1a3868', native_tib: null, native_name_yi: null, native_kor: '쪽빛 / 남색', ethnic_id: 3, description: '朝鲜族最具代表性的蓝色，源于蓼蓝草发酵染色。韩服深色系基础色，也是오방색中"青"的核心呈现。' },
  { color_id: 41, name: '深蓝', hex: '#284070', native_tib: null, native_name_yi: null, native_kor: '감색', ethnic_id: 3, description: '多次反复浸染的深靛蓝，用于士大夫道袍与官服。染愈久色愈深沉，体现"岁月沉淀"的审美。' },
  { color_id: 42, name: '玉色', hex: '#48607a', native_tib: null, native_name_yi: null, native_kor: '옥색', ethnic_id: 3, description: '浅淡灰蓝色，因色泽温润如玉而得名。朝鲜时代贵族女性服饰常用色，传达清雅内敛的气质。与深蓝同源（蓝靛），仅浸染次数与浓度不同。' },
  { color_id: 43, name: '红花红', hex: '#c03828', native_tib: null, native_name_yi: null, native_kor: '연지빛', ethnic_id: 3, description: '红花提炼的正红色，传统婚嫁与庆典主色调。연지(胭脂)之名源于其用于化妆品与唇脂的双重用途。' },
  { color_id: 44, name: '苏木深红', hex: '#882018', native_tib: null, native_name_yi: null, native_kor: '소방목', ethnic_id: 3, description: '进口苏木心材媒染所得深紫红色，为宫廷贵重染料。朝鲜实录记载"染价甚重"，非平民所能常用。' },
  { color_id: 45, name: '茜草红', hex: '#983020', native_tib: null, native_name_yi: null, native_kor: '꼭두서니적', ethnic_id: 3, description: '半岛本土茜草根染制的砖红色。成本低于红花和苏木，是民间麻布棉布最广泛使用的红色来源。' },
  { color_id: 46, name: '栀子黄', hex: '#d0a018', native_tib: null, native_name_yi: null, native_kor: '치자색', ethnic_id: 3, description: '栀子果实直染的明亮正黄。含藏花素，无需媒染剂即可得鲜亮黄色，韩国天然染色博物馆黄色系代表色。' },
  { color_id: 47, name: '黄柏黄', hex: '#987010', native_tib: null, native_name_yi: null, native_kor: '황백색', ethnic_id: 3, description: '黄柏树皮所染偏暗黄色。含小檗碱呈碱性，兼具防虫功能，传统上用于染制需长期存放的织物。' },
  { color_id: 48, name: '洋葱皮金', hex: '#c89018', native_tib: null, native_name_yi: null, native_kor: '황금색', ethnic_id: 3, description: '废弃洋葱外皮提取的金黄色，民间最易获取的天然黄色素。铁媒染可变为橄榄绿，体现"废物利用"的传统智慧。' },
  { color_id: 49, name: '槐花黄', hex: '#b88820', native_tib: null, native_name_yi: null, native_kor: '괴화황금빛', ethnic_id: 3, description: '槐花蕾含芦丁所染柠檬金黄。朝鲜时代宫廷与民间均广泛使用，色牢度较高，耐洗晒。' },
  { color_id: 50, name: '姜黄金', hex: '#c07010', native_tib: null, native_name_yi: null, native_kor: '울금색', ethnic_id: 3, description: '姜黄根茎所染金橙色，色泽浓烈鲜明。韩国天然染色博物馆重要展品之一，亦用于食品着色。' },
  { color_id: 51, name: '五倍子黑', hex: '#141210', native_tib: null, native_name_yi: null, native_kor: '흑색', ethnic_id: 3, description: '오방色之"黑"的代表色。盐肤木虫瘿（오배자）富含单宁，铁媒染后得纯正乌黑色，是丧服与僧袍的主要染料。' },
  { color_id: 52, name: '栗壳棕', hex: '#4a3220', native_tib: null, native_name_yi: null, native_kor: '갈색', ethnic_id: 3, description: '板栗外壳煮染的棕褐色。单宁含量高，与五倍子叠染可调出多层次灰褐至近黑的色谱。' },
  { color_id: 53, name: '柿漆棕', hex: '#5a3818', native_tib: null, native_name_yi: null, native_kor: '감물색', ethnic_id: 3, description: '未熟青柿榨汁涂染氧化而成的深棕。防水性极佳，传统上既作染料也作防水涂层（갈비/纸伞涂层）。' },
  { color_id: 54, name: '苎麻白', hex: '#e8e0d0', native_tib: null, native_name_yi: null, native_kor: '흰색', ethnic_id: 3, description: '苎麻纤维经漂煮后的天然米白色。오방色之"白"，象征纯洁与清净。夏季한복首选面料本色。' },
  { color_id: 55, name: '石榴绿褐', hex: '#506040', native_tib: null, native_name_yi: null, native_kor: '황갈색', ethnic_id: 3, description: '石榴皮媒染所得橄榄绿褐色。鞣酸含量高，明矾/铁不同媒染可跨越黄棕至深绿的宽色域。' },
];

const FALLBACK_DYES = [
  // Shared
  { dye_id: 1, dye_name: '茜草', dye_type: 'plant', color_hex: '#9e2a2a', native_name_tib: 'མཚལ', native_name_yi: 'ꌺꑊ', latin_name: 'Rubia cordifolia', ethnic_id: null, description: '最古老的红色染料之一，藏彝朝三族通用', craft_process: '根部煎煮提取茜素，加明矾媒染得砖红至朱红' },
  { dye_id: 2, dye_name: '姜黄', dye_type: 'plant', color_hex: '#d4a020', native_name_tib: 'གར་ཚ', native_name_yi: 'ꋊ', latin_name: 'Curcuma longa', ethnic_id: null, description: '三族通用黄色染料，含姜黄素', craft_process: '根茎直接煮染得明亮正黄；铁媒染变橄榄黄' },
  { dye_id: 3, dye_name: '蓝靛', dye_type: 'plant', color_hex: '#1a3a68', native_name_tib: 'སྔོ་མ', native_name_yi: 'ꌠꌭ', latin_name: 'Indigofera tinctoria', ethnic_id: null, description: '最重要的蓝色染料，叶发酵加石灰沉淀', craft_process: '叶发酵加石灰沉淀为靛泥，建还原缸浸染' },
  { dye_id: 4, dye_name: '核桃皮', dye_type: 'plant', color_hex: '#3a2510', native_name_tib: 'སྟར་བུ', native_name_yi: 'ꌺꁷ', latin_name: 'Juglans regia', ethnic_id: null, description: '传统黑色染料，藏彝两族通用', craft_process: '煎汁铁媒染得深棕至黑色，结实耐用不褪色' },
  { dye_id: 5, dye_name: '五倍子', dye_type: 'plant', color_hex: '#2a1a0a', native_name_tib: null, native_name_yi: 'ꋒꀕ', latin_name: 'Galla chinensis', ethnic_id: null, description: '含大量单宁，铁媒染后染出乌黑', craft_process: '铁媒染得乌黑，三族黑色主力之一' },
  { dye_id: 6, dye_name: '大黄', dye_type: 'plant', color_hex: '#b87a10', native_name_tib: 'ཆུ་རྩི', native_name_yi: null, latin_name: 'Rheum officinale', ethnic_id: 1, description: '根煎深黄，叶煎浅黄，叶罩染蓝纱得绿', craft_process: '根煎汁深黄；叶罩染蓝靛纱线可得绿色' },
  { dye_id: 7, dye_name: '紫胶', dye_type: 'animal', color_hex: '#7a1a1a', native_name_tib: 'རྒྱ་སྐེགས', native_name_yi: null, latin_name: 'Kerria lacca', ethnic_id: 1, description: '紫胶虫分泌树脂，直接染毛纱深红至紫红', craft_process: '树脂溶于热水直接染毛纱，牢度极高' },
  { dye_id: 8, dye_name: '藏红花', dye_type: 'plant', color_hex: '#c05028', native_name_tib: 'གུར་གུམ', native_name_yi: null, latin_name: 'Crocus sativus', ethnic_id: 1, description: '柱头浸泡提取橙红色素，贵族级用料', craft_process: '柱头浸泡提取，直染丝绸和礼仪布料' },
  { dye_id: 9, dye_name: '赤土', dye_type: 'mineral', color_hex: '#7a3018', native_name_tib: 'ས་ཁྲག', native_name_yi: null, latin_name: null, ethnic_id: 1, description: '赤铁矿粉末，史前最古老的颜料', craft_process: '粉末以胶液调和涂染粗麻布和皮革' },
  { dye_id: 10, dye_name: '矿蓝(挺石)', dye_type: 'mineral', color_hex: '#2a4e6a', native_name_tib: null, native_name_yi: null, latin_name: null, ethnic_id: 1, description: '江孜称"挺"的蓝矿石，研磨入缸浸染', craft_process: '蓝铜矿石研磨入缸加助媒升温浸染' },
  { dye_id: 11, dye_name: '飞燕草', dye_type: 'plant', color_hex: '#2e507a', native_name_tib: 'མེ་ཏོག་སྔོ', native_name_yi: null, latin_name: 'Delphinium', ethnic_id: 1, description: '高原飞燕草花瓣浸提紫蓝色', craft_process: '花瓣浸提偏紫蓝色调，用于邦典细彩纱' },
  { dye_id: 12, dye_name: '小檗', dye_type: 'plant', color_hex: '#9a6a10', native_name_tib: 'ལྕང་མ', native_name_yi: null, latin_name: 'Berberis', ethnic_id: null, description: '含小檗碱，媒染变色丰富', craft_process: '明矾媒染金黄，铁媒染棕黄，铜媒染草绿' },
  { dye_id: 13, dye_name: '高原草绿(showang)', dye_type: 'plant', color_hex: '#387048', native_name_tib: 'ཤོ་ཝང', native_name_yi: null, latin_name: null, ethnic_id: 1, description: '藏帕南-噶普特有草本，全球唯一记录', craft_process: '直接提取绿色素用于毛纱' },
  { dye_id: 14, dye_name: '地衣(藏)', dye_type: 'lichen', color_hex: '#2e5838', native_name_tib: 'བང་རྩེན', native_name_yi: null, latin_name: null, ethnic_id: 1, description: '高原地衣磨粉，藏中地区独有媒材', craft_process: '磨粉明矾媒染后呈深苔绿，需长时间浸煮' },
  { dye_id: 15, dye_name: '荞麦壳', dye_type: 'plant', color_hex: '#4a3020', native_name_tib: 'བྱི་རུ', native_name_yi: null, latin_name: 'Fagopyrum', ethnic_id: 1, description: '荞麦壳煎汁染棕褐', craft_process: '荞麦壳煎汁与茜草/核桃皮组合染法' },
  { dye_id: 16, dye_name: '苏木', dye_type: 'plant', color_hex: '#882018', native_name_tib: null, native_name_yi: 'ꃮꁱ', latin_name: 'Caesalpinia sappan', ethnic_id: null, description: '明矾媒染朱红，碱性媒染紫红', craft_process: '心材煎煮，明矾媒染朱红，碱染紫红' },
  { dye_id: 17, dye_name: '红花', dye_type: 'plant', color_hex: '#b84030', native_name_tib: null, native_name_yi: null, latin_name: 'Carthamus tinctorius', ethnic_id: null, description: '碱性水提黄素，酸性乌梅水提红素', craft_process: '碱提黄素酸提红素，直染橙红操作简便' },
  { dye_id: 18, dye_name: '朱砂', dye_type: 'mineral', color_hex: '#c04828', native_name_tib: null, native_name_yi: 'ꆿ', latin_name: 'Cinnabar', ethnic_id: 2, description: '朱砂矿研磨入漆，漆器三色之红底', craft_process: '矿研磨入生漆调配' },
  { dye_id: 19, dye_name: '锅烟', dye_type: 'synthetic', color_hex: '#0a0a0a', native_name_tib: null, native_name_yi: 'ꑊꀕ', latin_name: null, ethnic_id: 2, description: '锅底烟炱与生漆调和，漆器黑底漆', craft_process: '锅底烟炱调和生漆涂染' },
  { dye_id: 20, dye_name: '栎实/橡果', dye_type: 'plant', color_hex: '#1a1510', native_name_tib: null, native_name_yi: 'ꑸꁱ', latin_name: 'Quercus', ethnic_id: 2, description: '栎果含高单宁，铁媒染得深黑', craft_process: '铁媒染深黑，与五倍子组合' },
  { dye_id: 21, dye_name: '栀子', dye_type: 'plant', color_hex: '#d0a018', native_name_tib: null, native_name_yi: 'ꑸꆌ', latin_name: 'Gardenia jasminoides', ethnic_id: null, description: '含藏花素，直染无需媒染即得明黄', craft_process: '直染即得鲜亮黄色，不耐晒' },
  { dye_id: 22, dye_name: '槐米', dye_type: 'plant', color_hex: '#988010', native_name_tib: null, native_name_yi: 'ꃤꅉ', latin_name: 'Sophora japonica', ethnic_id: null, description: '含芦丁，媒染变色范围广', craft_process: '明矾媒染柠檬黄至金黄，铁媒染橄榄绿' },
  { dye_id: 23, dye_name: '紫草', dye_type: 'plant', color_hex: '#502858', native_name_tib: null, native_name_yi: 'ꀉꇭ', latin_name: 'Lithospermum', ethnic_id: 2, description: '含紫草醌，媒染变色丰富', craft_process: '铁媒染蓝紫，铜媒染偏红紫' },
  { dye_id: 24, dye_name: '板栗壳', dye_type: 'plant', color_hex: '#503820', native_name_tib: null, native_name_yi: 'ꌺꇬ', latin_name: 'Castanea', ethnic_id: null, description: '栗壳富含单宁，煮汁铁媒染深棕', craft_process: '铁媒染深棕，与五倍子叠染加深' },
  // Korean-exclusive dyes (shared dyes use actual IDs from FALLBACK_DYES; ethnic assigned via intersection logic)
  { dye_id: 30, dye_name: '黄柏', dye_type: 'plant', color_hex: '#987010', native_name_tib: null, native_name_yi: null, latin_name: 'Phellodendron amurense', ethnic_id: 3, description: '含小檗碱呈碱性，兼具防虫功能', craft_process: '棉麻需先单宁媒染再染' },
  { dye_id: 31, dye_name: '洋葱皮', dye_type: 'plant', color_hex: '#c89018', native_name_tib: null, native_name_yi: null, latin_name: 'Allium cepa', ethnic_id: 3, description: '民间最易获取的天然黄色素', craft_process: '明矾媒染金黄，铁媒染橄榄绿' },
  { dye_id: 36, dye_name: '柿漆', dye_type: 'plant', color_hex: '#5a3818', native_name_tib: null, native_name_yi: null, latin_name: 'Diospyros kaki', ethnic_id: 3, description: '未熟青柿榨汁氧化变色，防水性极佳', craft_process: '涂染后与空气接触氧化变色' },
  { dye_id: 37, dye_name: '石榴皮', dye_type: 'plant', color_hex: '#506040', native_name_tib: null, native_name_yi: null, latin_name: 'Punica granatum', ethnic_id: 3, description: '鞣酸含量高，媒染变色范围广', craft_process: '明矾媒染黄棕，铁媒染深绿至深褐' },
  // Korean shared dyes NOT present in DB — added as Korean-exclusive fallback
  { dye_id: 38, dye_name: '红花', dye_type: 'plant', color_hex: '#c03828', native_name_tib: null, native_name_yi: null, latin_name: 'Carthamus tinctorius', ethnic_id: 3, description: '碱性水提黄素，酸性乌梅水提红素，朝鲜族婚庆传统红色染料', craft_process: '碱提黄素酸提红素，直染橙红' },
  { dye_id: 39, dye_name: '槐米', dye_type: 'plant', color_hex: '#988010', native_name_tib: null, native_name_yi: null, latin_name: 'Sophora japonica', ethnic_id: 3, description: '槐花蕾含芦丁，媒染得柠檬金黄，朝鲜宫廷民间均广泛使用', craft_process: '明矾媒染柠檬黄至金黄，铁媒染橄榄绿' },
];

const FALLBACK_LINKS = [
  // Tibetan colors -> dyes
  { color_id: 1, dye_id: 1 },  // 茜草赭红 -> 茜草
  { color_id: 2, dye_id: 7 },  // 紫胶深红 -> 紫胶
  { color_id: 3, dye_id: 8 },  // 藏红花橙红 -> 藏红花
  { color_id: 4, dye_id: 9 },  // 赤土棕红 -> 赤土
  { color_id: 5, dye_id: 16 }, // 枣红紫红 -> 苏木(江孜)
  { color_id: 6, dye_id: 3 },  // 蓝靛 -> 蓝靛
  { color_id: 7, dye_id: 10 }, // 矿蓝 -> 矿蓝(挺石)
  { color_id: 8, dye_id: 11 }, // 飞燕草紫蓝 -> 飞燕草
  { color_id: 9, dye_id: 11 }, // 高山蓼青蓝 -> 飞燕草
  { color_id: 10, dye_id: 6 }, // 大黄深黄 -> 大黄
  { color_id: 11, dye_id: 2 }, // 姜黄金黄 -> 姜黄
  { color_id: 12, dye_id: 12 }, // 小檗棕黄 -> 小檗
  { color_id: 13, dye_id: 9 }, // 雄黄矿黄 -> 赤土(矿物)
  { color_id: 14, dye_id: 13 }, // 高原草绿 -> showang
  { color_id: 15, dye_id: 14 }, // 地衣苔绿 -> 地衣
  { color_id: 16, dye_id: 13 }, // 翠草绿 -> showang
  { color_id: 17, dye_id: 6 }, // 套染草绿 -> 大黄(套染)
  { color_id: 18, dye_id: 4 }, // 核桃皮黑 -> 核桃皮
  { color_id: 19, dye_id: 15 }, // 荞麦棕褐 -> 荞麦壳
  // Yi colors -> dyes
  { color_id: 22, dye_id: 1 },  // 茜草红 -> 茜草
  { color_id: 23, dye_id: 16 }, // 苏木深红 -> 苏木
  { color_id: 24, dye_id: 18 }, // 朱砂红 -> 朱砂
  { color_id: 25, dye_id: 17 }, // 红花橙红 -> 红花
  { color_id: 26, dye_id: 3 },  // 靛黑 -> 蓝靛
  { color_id: 27, dye_id: 5 },  // 五倍子黑 -> 五倍子
  { color_id: 28, dye_id: 4 },  // 核桃皮黑(彝) -> 核桃皮
  { color_id: 29, dye_id: 19 }, // 锅烟黑 -> 锅烟
  { color_id: 30, dye_id: 20 }, // 栎实黑 -> 栎实
  { color_id: 31, dye_id: 9 },  // 石黄矿黄 -> (矿物)
  { color_id: 32, dye_id: 21 }, // 栀子黄 -> 栀子
  { color_id: 33, dye_id: 2 },  // 姜黄金橙 -> 姜黄
  { color_id: 34, dye_id: 22 }, // 槐米黄 -> 槐米
  { color_id: 35, dye_id: 3 },  // 靛青蓝 -> 蓝靛
  { color_id: 36, dye_id: 23 }, // 紫草紫 -> 紫草
  { color_id: 37, dye_id: 24 }, // 板栗壳棕 -> 板栗壳
  { color_id: 38, dye_id: 12 }, // 小檗草绿 -> 小檗
  // Korean colors -> dyes (dye_ids are actual, not refs — intersection logic handles ethnic assignment)
  { color_id: 40, dye_id: 3 },   // 靛青 → 蓝靛
  { color_id: 41, dye_id: 3 },   // 深蓝 → 蓝靛 多次浸染
  { color_id: 42, dye_id: 3 },   // 玉色 → 蓝靛 浅浸
  { color_id: 43, dye_id: 17 },  // 红花红 → 红花
  { color_id: 44, dye_id: 16 },  // 苏木深红 → 苏木
  { color_id: 45, dye_id: 1 },   // 茜草红 → 茜草
  { color_id: 46, dye_id: 21 },  // 栀子黄 → 栀子
  { color_id: 47, dye_id: 30 },  // 黄柏黄 → 黄柏 (Korean-exclusive)
  { color_id: 48, dye_id: 31 },  // 洋葱皮金 → 洋葱皮 (Korean-exclusive)
  { color_id: 49, dye_id: 22 },  // 槐花黄 → 槐米
  { color_id: 50, dye_id: 2 },   // 姜黄金 → 姜黄
  { color_id: 51, dye_id: 5 },   // 五倍子黑 → 五倍子
  { color_id: 52, dye_id: 24 },  // 栗壳棕 → 板栗壳
  { color_id: 53, dye_id: 36 },  // 柿漆棕 → 柿漆 (Korean-exclusive)
  { color_id: 55, dye_id: 37 },  // 石榴绿褐 → 石榴皮 (Korean-exclusive)
];

function buildGraphFromData(
  colors: FallbackColor[],
  dyes: FallbackDye[],
  links: FallbackLink[]
): { nodes: GraphNode[]; linkData: LinkData[] } {
  const colorNodes: ColorNode[] = colors.map(c => ({
    id: `c${c.color_id}`,
    type: 'color',
    data: {
      color_id: c.color_id,
      name: c.name,
      hex: c.hex,
      nativeTib: c.native_tib || undefined,
      nativeYi: c.native_name_yi || undefined,
      nativeKor: c.native_kor || undefined,
      ethnic: c.ethnic_id === 1 ? 'tibetan' : c.ethnic_id === 2 ? 'yi' : c.ethnic_id === 3 ? 'korean' : 'shared',
      description: (c as any).description || undefined,
    },
    group: c.ethnic_id === 1 ? 0 : c.ethnic_id === 2 ? 1 : c.ethnic_id === 3 ? 2 : 3,
  }));

  // ========= 交运算：根据相连颜色的 ethnic_id 动态决定染料节点归属 =========
  const colorEthnicMap = new Map<number, number>();
  for (const c of colors) {
    colorEthnicMap.set(c.color_id, c.ethnic_id);
  }
  const dyeEthnicMap = new Map<number, Set<number>>();
  for (const link of links) {
    if (isNaN(link.dye_id) || isNaN(link.color_id)) continue;
    const cEthnic = colorEthnicMap.get(link.color_id);
    if (cEthnic === undefined) continue;
    if (!dyeEthnicMap.has(link.dye_id)) {
      dyeEthnicMap.set(link.dye_id, new Set());
    }
    dyeEthnicMap.get(link.dye_id)!.add(cEthnic);
  }
  function resolveDyeEthnic(dyeId: number): { ethnic: string; group: number } {
    const ethnicSet = dyeEthnicMap.get(dyeId);
    if (!ethnicSet || ethnicSet.size === 0) return { ethnic: 'shared', group: 3 };
    if (ethnicSet.size === 1) {
      const eId = [...ethnicSet][0];
      return {
        ethnic: eId === 1 ? 'tibetan' : eId === 2 ? 'yi' : eId === 3 ? 'korean' : 'shared',
        group: eId === 1 ? 0 : eId === 2 ? 1 : eId === 3 ? 2 : 3,
      };
    }
    return { ethnic: 'shared', group: 3 };
  }

  const dyeNodes: DyeNode[] = dyes.map(d => {
    const eg = resolveDyeEthnic(d.dye_id);
    return {
      id: `d${d.dye_id}`,
      type: 'dye',
      data: {
        dye_id: d.dye_id,
        name: d.dye_name,
        type: d.dye_type,
        colorHex: d.color_hex || undefined,
        nativeTib: d.native_name_tib || undefined,
        nativeYi: d.native_name_yi || undefined,
        nativeKor: (d as any).native_name_kor || undefined,
        latin: d.latin_name || undefined,
        ethnic: eg.ethnic,
        desc: d.description || undefined,
        craft: d.craft_process || undefined,
      },
      group: eg.group,
    };
  });

  const nodes: GraphNode[] = [...colorNodes, ...dyeNodes];
  const nodeIds = new Set(nodes.map(n => n.id));
  const dyeMap = new Map(dyes.map(d => [d.dye_id, d]));

  // Filter invalid links (NaN IDs, missing nodes) — defensive against data rot
  const linkData: LinkData[] = links
    .filter(l => !isNaN(l.dye_id) && !isNaN(l.color_id))
    .map(l => ({
      source: `c${l.color_id}`,
      target: `d${l.dye_id}`,
      color: DYE_TYPE_COLORS[dyeMap.get(l.dye_id)?.dye_type || 'plant'],
    }))
    .filter(l => nodeIds.has(l.source) && nodeIds.has(l.target));

  return { nodes, linkData };
}

// ==================== Component ====================
export const CraftsSection = () => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<d3.Simulation<any, undefined> | null>(null);
  const [selectedFilters, setSelectedFilters] = useState<Set<string>>(new Set());

  const buildGraph = useCallback(async () => {
    try {
      const [colorsRes, dyesRes, mapRes] = await Promise.all([
        supabase.from('kg_colors').select('color_id, color_name, hex_code, native_name_tib, native_name_yi, native_name_kor, node_ethnic_id'),
        supabase.from('kg_dyes').select('dye_id, dye_name, dye_type, color_hex, native_name_tib, native_name_yi, latin_name, description, craft_process'),
        supabase.from('kg_color_dye_map').select('color_id, dye_id'),
      ]);

      const fallbackColorEth = new Map(FALLBACK_COLORS.map(c => [c.color_id, c.ethnic_id]));

      // node_ethnic_id column was re-added 2026-06-02 — prefer DB value, fall back to hardcoded map
      const dbColors = colorsRes.data?.length ? colorsRes.data.map((c: any) => ({
        color_id: c.color_id, name: c.color_name, hex: c.hex_code,
        native_tib: c.native_name_tib, native_name_yi: c.native_name_yi, native_kor: c.native_name_kor || null,
        ethnic_id: c.node_ethnic_id ?? fallbackColorEth.get(c.color_id) ?? 0,
      })) : [];
      // dyes: ethnic_id assignment handled by intersection logic in buildGraphFromData
      const dbDyes = dyesRes.data?.length ? dyesRes.data.map((d: any) => ({
        dye_id: d.dye_id, dye_name: d.dye_name, dye_type: d.dye_type, color_hex: d.color_hex,
        native_name_tib: d.native_name_tib, native_name_yi: d.native_name_yi,
        latin_name: d.latin_name,
        description: d.description, craft_process: d.craft_process,
      })) : [];
      const dbLinks = mapRes.data?.length ? mapRes.data.map((m: any) => ({
        color_id: m.color_id, dye_id: m.dye_id,
      })) : [];

      const hasDbData = dbColors.length > 0;
      const koreanFallbackColors = FALLBACK_COLORS.filter(c => c.ethnic_id === 3);
      const colors = hasDbData ? [...dbColors, ...koreanFallbackColors] : FALLBACK_COLORS;

      // Korean-exclusive dye IDs (黄柏/洋葱皮/柿漆/石榴皮): offset to avoid DB collision
      const KOREAN_DYE_OFFSET = 100;
      const KOREAN_EXCLUSIVE_IDS = new Set([30, 31, 36, 37]);
      // Shared dyes Korean uses that may be missing from DB (红花/槐米)
      const KOREAN_SHARED_DYE_IDS = [17, 22];
      const dbDyeIdSet = new Set(dbDyes.map((d: any) => d.dye_id));

      const extraDyes: any[] = [];
      if (hasDbData) {
        extraDyes.push(...FALLBACK_DYES
          .filter(d => KOREAN_EXCLUSIVE_IDS.has(d.dye_id))
          .map(d => ({ ...d, dye_id: d.dye_id + KOREAN_DYE_OFFSET })));
        extraDyes.push(...FALLBACK_DYES
          .filter(d => KOREAN_SHARED_DYE_IDS.includes(d.dye_id) && !dbDyeIdSet.has(d.dye_id)));
      }
      const dyes = hasDbData ? [...dbDyes, ...extraDyes] : FALLBACK_DYES;

      // Korean fallback links: offset exclusive dye IDs when DB active, shared are already actual IDs
      const koreanLinks = FALLBACK_LINKS.filter(l => l.color_id >= 40).map(l => {
        if (hasDbData && KOREAN_EXCLUSIVE_IDS.has(l.dye_id)) {
          return { color_id: l.color_id, dye_id: l.dye_id + KOREAN_DYE_OFFSET };
        }
        return l;
      });
      const links = hasDbData ? [...dbLinks, ...koreanLinks] : FALLBACK_LINKS;

      return buildGraphFromData(colors, dyes, links);
    } catch (e) {
      // DB unreachable — use full fallback (FALLBACK_LINKS already uses actual dye IDs, no resolution needed)
      console.warn('[CraftsSection] DB query failed, using fallback:', e);
      return buildGraphFromData(FALLBACK_COLORS, FALLBACK_DYES, FALLBACK_LINKS);
    }
  }, []);

  // Use IntersectionObserver to init graph only when container is visible
  const initDone = useRef(false);
  useEffect(() => {
    const container = containerRef.current;
    const svgEl = svgRef.current;
    if (!container || !svgEl) return;

    // If already initialized, skip
    if (initDone.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !initDone.current) {
            initDone.current = true;
            observer.disconnect();
            // Container is now visible — build and render graph
            buildGraph().then(({ nodes, linkData }) => {
              const W = container.clientWidth || 1200;
              renderGraph(W, nodes, linkData);
            }).catch((e) => {
              console.error('[CraftsSection] renderGraph failed:', e);
              // Emergency fallback — FALLBACK_LINKS already uses actual dye IDs (no ref resolution needed)
              try {
                const fallback = buildGraphFromData(FALLBACK_COLORS, FALLBACK_DYES, FALLBACK_LINKS);
                const W = container.clientWidth || 1200;
                renderGraph(W, fallback.nodes, fallback.linkData);
              } catch (e2) {
                console.error('[CraftsSection] emergency fallback also failed:', e2);
              }
            });
          }
        }
      },
      { threshold: 0.05 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [buildGraph]);

  function renderGraph(W: number, nodes: GraphNode[], linkData: LinkData[]) {
      const container = containerRef.current!;
      const svg = d3.select(svgRef.current!);
      svg.selectAll('*').remove();

      // Stop any previous simulation to prevent "node not found"
      simulationRef.current?.stop();
      simulationRef.current = null;

      // Filter out links whose source/target don't exist in nodes
      const nodeIds = new Set(nodes.map(n => n.id));
      const safeLinks = linkData.filter(l => nodeIds.has(l.source as string) && nodeIds.has(l.target as string));
      if (safeLinks.length < linkData.length) {
        console.warn(`[CraftsSection] Filtered out ${linkData.length - safeLinks.length} orphan links`);
      }

      const H = 700;
      svg.attr('viewBox', [0, 0, W, H]);

      const g = svg.append('g');
      const zoom = d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.3, 4])
        .filter((event) => {
          // 触屏交给页面滚动，避免图谱窗口吞掉滑动
          if (typeof event.type === 'string' && event.type.startsWith('touch')) return false;
          return !event.button;
        })
        .on('zoom', (e) => g.attr('transform', e.transform));
      svg.call(zoom);
      svg.on('dblclick.zoom', null);

      // Force simulation with 4 groups
      const groupX = (d: any) => {
        const grp = d.group ?? 3;
        if (grp === 0) return W * 0.18;   // Tibetan
        if (grp === 1) return W * 0.40;   // Yi
        if (grp === 2) return W * 0.64;   // Korean
        return W * 0.86;                   // Shared
      };

      const nodeCount = nodes.length;
      const chargeStrength = nodeCount > 60 ? -200 : -280;
      const linkDist = nodeCount > 60 ? 90 : 120;

      const simulation = d3.forceSimulation(nodes as any)
        .force('link', d3.forceLink(safeLinks as any).id((d: any) => d.id).distance(linkDist).strength(0.25))
        .force('charge', d3.forceManyBody().strength(chargeStrength))
        .force('center', d3.forceCenter(W / 2, H / 2))
        .force('collision', d3.forceCollide().radius((d: any) => d.type === 'color' ? 34 : 44))
        .force('x', d3.forceX((d: any) => groupX(d)).strength(0.06))
        .force('y', d3.forceY(H / 2).strength(0.03));

      simulationRef.current = simulation;

      // Draw links
      const link = g.selectAll('.kg-link').data(safeLinks).join('line')
        .attr('class', 'kg-link')
        .attr('stroke', (d: any) => d.color)
        .attr('stroke-opacity', 0.3)
        .attr('stroke-width', 1.2);

      // Color nodes
      const colorNodes = nodes.filter(n => n.type === 'color');
      const colorGroup = g.selectAll('.kg-color-node').data(colorNodes).join('g')
        .attr('class', 'kg-color-node')
        .style('cursor', 'pointer');

      colorGroup.append('circle').attr('r', 30).attr('fill', (d: any) => d.data.hex).attr('opacity', 0.12);
      colorGroup.append('circle')
        .attr('r', 24).attr('fill', (d: any) => d.data.hex)
        .attr('stroke', (d: any) => luminance(d.data.hex) > 0.45 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)')
        .attr('stroke-width', 1.2);

      const hasNative = (d: any) => d.data.nativeTib || d.data.nativeYi || d.data.nativeKor;
      colorGroup.append('text')
        .attr('dy', (d: any) => hasNative(d) ? -3 : 3)
        .attr('fill', (d: any) => textColorFor(d.data.hex))
        .style('font-size', '9.5px').style('font-weight', '500').style('text-anchor', 'middle')
        .style('pointer-events', 'none')
        .text((d: any) => d.data.name.length > 5 ? d.data.name.slice(0, 5) + '..' : d.data.name);

      colorGroup.filter((d: any) => hasNative(d)).append('text')
        .attr('dy', 8).attr('fill', (d: any) => textColorFor(d.data.hex))
        .style('font-size', '8.5px').style('text-anchor', 'middle').style('pointer-events', 'none')
        .text((d: any) => d.data.nativeTib || d.data.nativeYi || d.data.nativeKor);

      // Dye nodes
      const dyeNodes = nodes.filter(n => n.type === 'dye');
      const dyeGroup = g.selectAll('.kg-dye-node').data(dyeNodes).join('g')
        .attr('class', 'kg-dye-node')
        .style('cursor', 'pointer');

      dyeGroup.append('rect')
        .attr('x', -48).attr('y', -13).attr('width', 96).attr('height', 26)
        .attr('rx', 6).attr('ry', 6)
        .attr('fill', 'rgba(18,20,28,0.9)')
        .attr('stroke', (d: any) => DYE_TYPE_COLORS[d.data.type])
        .attr('stroke-width', 1.5);

      dyeGroup.append('circle').attr('cx', -38).attr('cy', 0).attr('r', 3.5)
        .attr('fill', (d: any) => DYE_TYPE_COLORS[d.data.type]);

      dyeGroup.append('text')
        .attr('x', 2).attr('dy', '0.35em')
        .attr('fill', '#e0dcd4')
        .style('font-size', '10px').style('font-weight', '500').style('text-anchor', 'middle')
        .style('dominant-baseline', 'central').style('pointer-events', 'none')
        .text((d: any) => d.data.name.length > 6 ? d.data.name.slice(0, 6) + '..' : d.data.name);

      // Tooltip logic
      const tooltip = tooltipRef.current!;

      function showTooltip(event: MouseEvent, node: GraphNode) {
        const d = node.data;
        let html = '';

        if (node.type === 'color') {
          const c = d as ColorNode['data'];
          const ethnicLabel = c.ethnic === 'tibetan' ? '藏族' : c.ethnic === 'yi' ? '彝族' : c.ethnic === 'korean' ? '朝鲜族' : '';
          html += `<div style="font-size:14px;font-weight:600;color:#f0ece4;margin-bottom:4px"><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${c.hex};margin-right:4px;vertical-align:middle;border:1px solid rgba(255,255,255,.2)"></span>${c.name}</div>`;
          if (c.nativeTib) html += `<div style="font-size:12px;color:#a0a0a0;margin-bottom:4px">${c.nativeTib}</div>`;
          if (c.nativeYi) html += `<div style="font-size:12px;color:#a0a0a0;margin-bottom:4px">${c.nativeYi}</div>`;
          if (c.nativeKor) html += `<div style="font-size:12px;color:#a0a0a0;margin-bottom:4px">${c.nativeKor}</div>`;
          html += `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:#888">Hex</span><span style="color:#d0ccc4">${c.hex}</span></div>`;
          html += `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:#888">民族</span><span style="color:#d0ccc4">${ethnicLabel}</span></div>`;
          if (c.description) html += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08);color:#999;font-size:12px;line-height:1.6">${c.description}</div>`;
        } else {
          const dy = d as DyeNode['data'];
          html += `<div style="font-size:14px;font-weight:600;color:#f0ece4;margin-bottom:4px">${dy.name}</div>`;
          const nativeStr = [dy.nativeTib, dy.nativeYi, dy.nativeKor].filter(Boolean).join(' / ');
          if (nativeStr) html += `<div style="font-size:12px;color:#a0a0a0;margin-bottom:8px">${nativeStr}</div>`;
          if (dy.latin) html += `<div style="font-size:12px;color:#a0a0a0;font-style:italic;margin-bottom:8px">${dy.latin}</div>`;
          const typeColor = DYE_TYPE_COLORS[dy.type] || '#888';
          html += `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:#888">类型</span><span><span style="display:inline-block;font-size:10px;padding:1px 7px;border-radius:4px;background:${typeColor}22;color:${typeColor}">${DYE_TYPE_LABELS[dy.type] || dy.type}</span></span></div>`;
          const ethnicLabel = dy.ethnic === 'tibetan' ? '藏族' : dy.ethnic === 'yi' ? '彝族' : dy.ethnic === 'korean' ? '朝鲜族' : '';
          html += `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:#888">归属</span><span style="color:#d0ccc4">${ethnicLabel}</span></div>`;
          // Show connected colors with minority language names
          const connectedColors = linkData
            .filter((l: any) => (l.source.id || l.source) === node.id || (l.target.id || l.target) === node.id)
            .map((l: any) => {
              const otherId = ((l.source.id || l.source) === node.id) ? (l.target.id || l.target) : (l.source.id || l.source);
              const cn = nodes.find(n => n.id === otherId);
              return cn?.type === 'color' ? cn.data : null;
            })
            .filter(Boolean) as ColorNode['data'][];
          if (connectedColors.length > 0) {
            html += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08);">`;
            html += `<div style="font-size:11px;color:#888;margin-bottom:6px;">可得颜色</div>`;
            connectedColors.slice(0, 8).forEach((c: any) => {
              html += `<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">`;
              html += `<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${c.hex};border:1px solid rgba(255,255,255,.15);flex-shrink:0"></span>`;
              html += `<span style="color:#d0ccc4;font-size:11px">${c.name}</span>`;
              const native = [c.nativeTib, c.nativeYi, c.nativeKor].filter(Boolean).join(' · ');
              if (native) html += `<span style="color:#777;font-size:10px">${native}</span>`;
              html += `</div>`;
            });
            if (connectedColors.length > 8) html += `<div style="color:#666;font-size:10px">... 等${connectedColors.length}种颜色</div>`;
            html += `</div>`;
          }
          if (dy.desc) html += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08);color:#999;font-size:12px">${dy.desc}</div>`;
          if (dy.craft) html += `<div style="margin-top:4px;font-size:12px;color:#999">工艺：${dy.craft}</div>`;
        }

        tooltip.innerHTML = html;
        tooltip.style.opacity = '1';
        positionTooltip(event);

        const connected = new Set(linkData
          .filter((l: any) => l.source.id === node.id || l.target.id === node.id)
          .flatMap((l: any) => [l.source.id || l.source, l.target.id || l.target])
        );
        connected.add(node.id);
        colorGroup.transition().duration(150).style('opacity', (n: any) => connected.has(n.id) ? 1 : 0.12);
        dyeGroup.transition().duration(150).style('opacity', (n: any) => connected.has(n.id) ? 1 : 0.12);
        link.transition().duration(150)
          .attr('stroke-opacity', (l: any) => (l.source.id || l.source) === node.id || (l.target.id || l.target) === node.id ? 0.85 : 0.04)
          .attr('stroke-width', (l: any) => (l.source.id || l.source) === node.id || (l.target.id || l.target) === node.id ? 2.5 : 1.2);
      }

      function hideTooltip() {
        tooltip.style.opacity = '0';
        colorGroup.transition().duration(200).style('opacity', 1);
        dyeGroup.transition().duration(200).style('opacity', 1);
        link.transition().duration(200).attr('stroke-opacity', 0.3).attr('stroke-width', 1.2);
      }

      function positionTooltip(event: MouseEvent) {
        const pad = 16;
        let x = event.clientX + pad;
        let y = event.clientY + pad;
        const rect = tooltip.getBoundingClientRect();
        if (x + rect.width > window.innerWidth - pad) x = event.clientX - rect.width - pad;
        if (y + rect.height > window.innerHeight - pad) y = event.clientY - rect.height - pad;
        tooltip.style.left = x + 'px';
        tooltip.style.top = y + 'px';
      }

      colorGroup
        .on('mouseenter', function (event, d) { showTooltip(event as unknown as MouseEvent, d as any); })
        .on('mousemove', function (event) { positionTooltip(event as unknown as MouseEvent); })
        .on('mouseleave', hideTooltip)
        .call(d3.drag<SVGGElement, any>()
          .on('start', (event, d) => { if (!event.active) simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
          .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
          .on('end', (event, d) => { if (!event.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; })
        );

      dyeGroup
        .on('mouseenter', function (event, d) { showTooltip(event as unknown as MouseEvent, d as any); })
        .on('mousemove', function (event) { positionTooltip(event as unknown as MouseEvent); })
        .on('mouseleave', hideTooltip)
        .call(d3.drag<SVGGElement, any>()
          .on('start', (event, d) => { if (!event.active) simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
          .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
          .on('end', (event, d) => { if (!event.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; })
        );

      simulation.on('tick', () => {
        link.attr('x1', (d: any) => d.source.x).attr('y1', (d: any) => d.source.y)
          .attr('x2', (d: any) => d.target.x).attr('y2', (d: any) => d.target.y);
        colorGroup.attr('transform', (d: any) => `translate(${d.x},${d.y})`);
        dyeGroup.attr('transform', (d: any) => `translate(${d.x},${d.y})`);
      });
    }

  // Filter — multi-select intersection
  useEffect(() => {
    const svg = d3.select(svgRef.current);
    const allNodes = svg.selectAll<SVGGElement, any>('.kg-color-node, .kg-dye-node');
    const allLinks = svg.selectAll<SVGLineElement, any>('.kg-link');
    const infoPanel = document.getElementById('ethInfoPanel');

    if (selectedFilters.size === 0) {
      allNodes.transition().duration(300).style('opacity', 1);
      allLinks.transition().duration(300).attr('stroke-opacity', 0.3);
      infoPanel?.classList.remove('visible');
    } else {
      const matchIds = new Set<string>();
      // Nodes whose ethnic matches any selected filter
      allNodes.data().forEach((n: any) => {
        if (selectedFilters.has(n.data.ethnic)) matchIds.add(n.id);
      });

      allNodes.transition().duration(300).style('opacity', (n) => matchIds.has(n.id) ? 1 : 0.05);
      allLinks.transition().duration(300).attr('stroke-opacity', (l: any) => {
        const s = l.source.id || l.source;
        const t = l.target.id || l.target;
        return matchIds.has(s) && matchIds.has(t) ? 0.85 : 0.02;
      });

      // Show info panel only when single ethnic selected
      infoPanel?.classList.toggle('visible', selectedFilters.size === 1);
    }
  }, [selectedFilters]);

  if (isMobile) {
    return (
      <section id="crafts" className="py-10 px-4 bg-[#0f1117] scroll-mt-16">
        <div className="rounded-lg border border-white/10 bg-white/10 backdrop-blur-md px-3 pt-3 text-white">
          <SectionTitle
            title="CRAFTS & MATERIALS"
            subtitle="本草金石：颜料之源"
            className="mb-0 border-white/10 pb-4"
            onClick={() => navigate('/dye-encyclopedia')}
          />
        </div>
      </section>
    );
  }

  return (
    <section id="crafts" className="py-12 md:py-24 px-4 md:px-12 bg-[#0f1117] scroll-mt-16">
      <SectionTitle
        title="CRAFTS & MATERIALS"
        subtitle="本草金石：颜料之源"
        className="border-white/10"
        onClick={() => navigate('/dye-encyclopedia')}
      />

      {/* Legend */}
      <div className="flex flex-wrap gap-6 mb-6 text-xs text-gray-400">
        <span className="flex items-center gap-2"><span className="w-3 h-3" style={{ background: '#639922' }} />植物染料</span>
        <span className="flex items-center gap-2"><span className="w-3 h-3" style={{ background: '#378ADD' }} />矿物染料</span>
        <span className="flex items-center gap-2"><span className="w-3 h-3" style={{ background: '#EF9F27' }} />动物/地衣</span>
        <span className="flex items-center gap-2"><span className="w-3 h-3" style={{ background: '#7F77DD' }} />复合/其他</span>
      </div>

      {/* Filter buttons — multi-select toggle chips */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setSelectedFilters(new Set())}
          className={`px-3 py-1.5 text-xs font-medium transition-all border ${
            selectedFilters.size === 0
              ? 'bg-white/10 border-white/20 text-white'
              : 'border-white/10 text-gray-500 hover:text-gray-300 hover:border-white/15'
          }`}
        >
          全部
        </button>
        {[
          { key: 'tibetan', label: '藏族', color: '#1a4f8a' },
          { key: 'yi', label: '彝族', color: '#b03020' },
          { key: 'korean', label: '朝鲜族', color: '#2a6040' },
        ].map(btn => {
          const isSelected = selectedFilters.has(btn.key);
          return (
            <button
              key={btn.key}
              onClick={() => {
                const next = new Set(selectedFilters);
                if (next.has(btn.key)) next.delete(btn.key);
                else next.add(btn.key);
                setSelectedFilters(next);
              }}
              className={`px-3 py-1.5 text-xs font-medium transition-all border ${
                isSelected
                  ? 'bg-white/10 border-white/20 text-white'
                  : 'border-white/10 text-gray-500 hover:text-gray-300 hover:border-white/15'
              }`}
            >
              <span className="inline-block w-1.5 h-1.5 mr-1.5 align-[-1px]" style={{ background: btn.color }} />
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Graph container */}
      <div
        ref={containerRef}
        className="relative rounded-lg overflow-hidden touch-pan-y"
        style={{ background: '#0f1117' }}
      >
        <svg ref={svgRef} className="w-full h-[360px] md:h-[700px] max-md:pointer-events-none" />

        <button
          type="button"
          onClick={() => navigate('/dye-encyclopedia')}
          className="md:hidden absolute inset-x-4 bottom-4 z-10 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-white/80 text-[11px] tracking-widest py-2.5"
        >
          单指滑动页面 · 点此打开完整图谱
        </button>

        {/* Tooltip */}
        <div
          ref={tooltipRef}
          className="fixed pointer-events-none z-50 opacity-0 transition-opacity duration-150"
          style={{
            background: 'rgba(18,20,28,.95)',
            border: '1px solid rgba(255,255,255,.12)',
            borderRadius: 10,
            padding: '14px 16px',
            maxWidth: 320,
            fontSize: '12.5px',
            lineHeight: 1.7,
            color: '#c8c4bc',
            backdropFilter: 'blur(12px)',
            boxShadow: '0 8px 32px rgba(0,0,0,.5)',
          }}
        />

        {/* Ethnic info panel */}
        <div
          id="ethInfoPanel"
          className="absolute top-4 right-4 transition-all duration-300 opacity-0 pointer-events-none -translate-y-2"
          style={{
            background: 'rgba(18,20,28,.85)',
            border: '1px solid rgba(255,255,255,.08)',
            borderRadius: 10,
            padding: '14px 18px',
            maxWidth: 280,
          }}
        >
          {selectedFilters.size === 1 && selectedFilters.has('yi') && (
            <>
              <h3 className="text-sm font-semibold mb-3 text-gray-300 tracking-wide">彝族三色体系</h3>
              <div className="flex gap-2 mb-2">
                {[
                  { char: 'ꁰ', name: '黑 · 土地', meaning: '高贵·庄重', bg: '#1a1a1a', color: '#e8e0d0' },
                  { char: 'ꀄ', name: '红 · 天空', meaning: '勇敢·火与太阳', bg: '#b83020', color: '#f5d8c8' },
                  { char: 'ꐖ', name: '黄 · 人类', meaning: '富裕·光明', bg: '#c88010', color: '#fff3d0' },
                ].map(item => (
                  <div key={item.name} className="w-20 rounded-lg p-2 text-center" style={{ background: item.bg }}>
                    <div className="text-2xl font-bold mb-0.5" style={{ color: item.color }}>{item.char}</div>
                    <div className="text-xs mb-0.5" style={{ color: item.char === 'ꁰ' ? '#b0a898' : item.char === 'ꀄ' ? '#f0c0a8' : '#ffe0a0' }}>{item.name}</div>
                    <div className="text-[9px] text-white/50">{item.meaning}</div>
                  </div>
                ))}
              </div>
            </>
          )}
          {selectedFilters.size === 1 && selectedFilters.has('tibetan') && (
            <>
              <h3 className="text-sm font-semibold mb-3 text-gray-300 tracking-wide">藏族五彩哈达</h3>
              <div className="flex gap-2 flex-wrap">
                {[
                  { char: 'སྔོན་པོ', name: '蓝·蓝天', bg: '#1a3a68', color: '#c0d8f8' },
                  { char: 'དཀར་པོ', name: '白·白云', bg: '#2a2520', color: '#d0c8b8' },
                  { char: 'སེར་པོ', name: '黄·大地', bg: '#b87a10', color: '#fff0d0' },
                  { char: 'ལྗང་ཁུ', name: '绿·江河', bg: '#387048', color: '#c0e8c8' },
                  { char: 'དམར་པོ', name: '红·神灵', bg: '#9e2a2a', color: '#f8d0c0' },
                ].map(item => (
                  <div key={item.name} className="rounded-lg px-2.5 py-2 text-center" style={{ background: item.bg }}>
                    <div className="text-sm font-bold mb-0.5" style={{ color: item.color }}>{item.char}</div>
                    <div className="text-[9px]" style={{ color: item.color }}>{item.name}</div>
                  </div>
                ))}
              </div>
            </>
          )}
          {selectedFilters.size === 1 && selectedFilters.has('korean') && (
            <>
              <h3 className="text-sm font-semibold mb-3 text-gray-300 tracking-wide">朝鲜族 오방色</h3>
              <div className="flex gap-2 flex-wrap">
                {[
                  { char: '청(青)', name: '青蓝·东方·木', bg: '#1a3868', color: '#c0d8f8' },
                  { char: '적(赤)', name: '赤红·南方·火', bg: '#a82818', color: '#f8e0d0' },
                  { char: '황(黃)', name: '黄色·中央·土', bg: '#d0a010', color: '#fff0c0' },
                  { char: '백(白)', name: '白色·西方·金', bg: '#2a2520', color: '#d0c8b8' },
                  { char: '흑(黑)', name: '黑色·北方·水', bg: '#1a1a1a', color: '#d0c8b8' },
                ].map(item => (
                  <div key={item.name} className="rounded-lg px-2.5 py-2 text-center" style={{ background: item.bg }}>
                    <div className="text-sm font-bold mb-0.5" style={{ color: item.color }}>{item.char}</div>
                    <div className="text-[9px]" style={{ color: item.color }}>{item.name}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Title */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-center pointer-events-none">
          <p className="hidden md:block text-[11px] text-white/30 tracking-[0.08em]">拖拽节点 · 滚轮缩放 · 悬浮查看详情</p>
        </div>
      </div>
    </section>
  );
};
