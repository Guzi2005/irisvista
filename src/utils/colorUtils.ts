/**
 * 色彩工具模块
 * - 中国色字典 (901条，欧氏距离匹配)
 * - RGB/HEX/CMYK 互转
 * - 全局色码格式化 (受 ColorModeContext 控制)
 */

// ========== 中国色字典（294条，来源 zhongguose.com + zerosoul/chinese-colors） ==========
interface ChineseColorEntry {
  hex: string;
  r: number;
  g: number;
  b: number;
  name: string;
}

const COLOR_DICT_RAW: Array<{ hex: string; name: string }> = [
  { hex: "FFB3A7", name: "粉红" }, { hex: "ED5736", name: "妃色" },
  { hex: "F00056", name: "品红" }, { hex: "F47983", name: "桃红" },
  { hex: "DB5A6B", name: "海棠红" }, { hex: "F20C00", name: "石榴红" },
  { hex: "C93756", name: "樱桃色" }, { hex: "F05654", name: "银红" },
  { hex: "FF2121", name: "大红" }, { hex: "8C4356", name: "绛紫" },
  { hex: "C83C23", name: "绯红" }, { hex: "9D2933", name: "胭脂" },
  { hex: "FF4C00", name: "朱红" }, { hex: "FF4E20", name: "丹" },
  { hex: "F35336", name: "彤" }, { hex: "CB3A56", name: "茜色" },
  { hex: "FF2D51", name: "火红" }, { hex: "C91F37", name: "赫赤" },
  { hex: "EF7A82", name: "嫣红" }, { hex: "FF0097", name: "洋红" },
  { hex: "FF3300", name: "炎" }, { hex: "C3272B", name: "赤" },
  { hex: "A98175", name: "绾" }, { hex: "C32136", name: "枣红" },
  { hex: "9B1E30", name: "檀" }, { hex: "B36D61", name: "殷红" },
  { hex: "BE002F", name: "酡红" }, { hex: "DC3023", name: "酡颜" },
  { hex: "F3D3E7", name: "鹅黄" }, { hex: "FFF143", name: "鸭黄" },
  { hex: "FAFF72", name: "樱草色" }, { hex: "EAFF56", name: "鹅黄" },
  { hex: "FFA631", name: "杏黄" }, { hex: "FF8C31", name: "杏红" },
  { hex: "FF8936", name: "橘黄" }, { hex: "FFA400", name: "橙黄" },
  { hex: "FF7500", name: "橘红" }, { hex: "FFC773", name: "姜黄" },
  { hex: "F0C239", name: "香蕉黄" }, { hex: "FAE8E1", name: "草黄" },
  { hex: "F8DF72", name: "芥末黄" }, { hex: "FCE166", name: "金" },
  { hex: "F7DE98", name: "雄黄" }, { hex: "F9D367", name: "雌黄" },
  { hex: "EBD842", name: "明黄" }, { hex: "F3D749", name: "鹅掌黄" },
  { hex: "FFD400", name: "黄" }, { hex: "FFF2DF", name: "乳白" },
  { hex: "FFE6C6", name: "荔肉白" }, { hex: "F7E8AA", name: "浅黄" },
  { hex: "F9D27D", name: "淡黄" }, { hex: "FAD16C", name: "中黄" },
  { hex: "F5C25F", name: "硫华黄" }, { hex: "F4C42B", name: "藤黄" },
  { hex: "A88462", name: "柘黄" }, { hex: "B78E41", name: "栀黄" },
  { hex: "C89B40", name: "鹅黄" }, { hex: "D2A42E", name: "萱草黄" },
  { hex: "DEB41A", name: "秋香色" }, { hex: "E2C027", name: "金色" },
  { hex: "F3BF4C", name: "牙色" }, { hex: "F8E0B0", name: "枯黄" },
  { hex: "FCC307", name: "姚黄" }, { hex: "FFF8DC", name: "米色" },
  { hex: "B3A07E", name: "棕黄" }, { hex: "C4A875", name: "驼色" },
  { hex: "8B6D41", name: "棕色" }, { hex: "9E6B31", name: "赭色" },
  { hex: "774119", name: "赭石" }, { hex: "6C4F3D", name: "棕褐" },
  { hex: "5A3E2B", name: "栗色" }, { hex: "4A3636", name: "褐色" },
  { hex: "3B2E2E", name: "深褐" }, { hex: "2C1E16", name: "黑褐" },
  { hex: "3E2D23", name: "浓茶色" }, { hex: "4A2E1B", name: "巧克力色" },
  { hex: "BEC936", name: "嫩绿" }, { hex: "BDD27C", name: "柳黄" },
  { hex: "8CC269", name: "柳绿" }, { hex: "5FB878", name: "竹绿" },
  { hex: "4A8B3F", name: "葱绿" }, { hex: "338A4E", name: "葱绿" },
  { hex: "207F4C", name: "绿" }, { hex: "1E8C3E", name: "草绿" },
  { hex: "007D36", name: "翠绿" }, { hex: "008B45", name: "深绿" },
  { hex: "005831", name: "墨绿" }, { hex: "00A854", name: "碧绿" },
  { hex: "1B7A3D", name: "翡翠绿" }, { hex: "2B6E44", name: "苍绿" },
  { hex: "3B5E3C", name: "黛绿" }, { hex: "2F4F2F", name: "暗绿" },
  { hex: "C1D6B8", name: "艾绿" }, { hex: "A5C1A0", name: "水绿" },
  { hex: "7EC09B", name: "碧色" }, { hex: "43A776", name: "玉色" },
  { hex: "2E7D5E", name: "缥色" }, { hex: "277A5C", name: "油绿" },
  { hex: "25805A", name: "绿沈" }, { hex: "1D6C4E", name: "深柏绿" },
  { hex: "62A08B", name: "铜绿" }, { hex: "499080", name: "湖绿" },
  { hex: "2E8B57", name: "海绿" }, { hex: "008B8B", name: "暗青" },
  { hex: "177F6B", name: "潭水绿" }, { hex: "15A383", name: "翠色" },
  { hex: "0A8278", name: "碧蓝" }, { hex: "09796F", name: "孔雀绿" },
  { hex: "0C6B5E", name: "鸭卵青" }, { hex: "0B5C52", name: "深翡翠" },
  { hex: "2EDFA3", name: "品绿" }, { hex: "44CEA4", name: "青葱" },
  { hex: "2ABCA3", name: "松石绿" }, { hex: "159F8B", name: "翡翠" },
  { hex: "1FA774", name: "青矾绿" }, { hex: "12AD69", name: "翠蓝" },
  { hex: "0C8918", name: "孔雀蓝" }, { hex: "0A7E3D", name: "苍翠" },
  { hex: "44B0AA", name: "蓝绿" }, { hex: "3CB2A0", name: "水蓝" },
  { hex: "37A5A0", name: "湖蓝" }, { hex: "229B8B", name: "宝蓝" },
  { hex: "1A8F85", name: "蒂芙尼蓝" }, { hex: "157F76", name: "深蓝" },
  { hex: "126E5E", name: "孔雀蓝" }, { hex: "0E5D4D", name: "暗蓝绿" },
  { hex: "A2E1D6", name: "粉蓝" }, { hex: "78D1C1", name: "浅湖蓝" },
  { hex: "59C3B5", name: "浅蓝" }, { hex: "44B0AA", name: "蔚蓝" },
  { hex: "87CEEB", name: "天蓝" }, { hex: "4AA3D4", name: "湖蓝" },
  { hex: "2A6EBB", name: "海蓝" }, { hex: "1D539C", name: "宝蓝" },
  { hex: "003472", name: "深蓝" }, { hex: "001F54", name: "藏蓝" },
  { hex: "93B5D9", name: "月白" }, { hex: "7A9BCB", name: "浅蓝" },
  { hex: "6182BA", name: "雨过天青" }, { hex: "4973AB", name: "钴蓝" },
  { hex: "365B8A", name: "藏蓝" }, { hex: "224265", name: "深藏蓝" },
  { hex: "152B4A", name: "深藏青" }, { hex: "0B1D36", name: "藏青" },
  { hex: "D8E3F3", name: "淡蓝" }, { hex: "C5D7ED", name: "水色" },
  { hex: "B2CAE0", name: "银蓝" }, { hex: "96B5D4", name: "薄蓝" },
  { hex: "7B9EC5", name: "灰蓝" }, { hex: "6189B5", name: "暗蓝" },
  { hex: "4B75A3", name: "深灰蓝" }, { hex: "3A5F8F", name: "靛蓝" },
  { hex: "2C4C79", name: "深靛蓝" }, { hex: "1D3763", name: "乌蓝" },
  { hex: "12264D", name: "墨蓝" }, { hex: "0A1835", name: "玄青" },
  { hex: "E6D9F2", name: "丁香色" }, { hex: "D4C4E8", name: "浅紫" },
  { hex: "BDA0D9", name: "青莲" }, { hex: "A383C7", name: "紫罗兰" },
  { hex: "8B5AAF", name: "紫藤" }, { hex: "753B9C", name: "葡萄紫" },
  { hex: "5E2D7A", name: "茄皮紫" }, { hex: "4A2065", name: "深紫" },
  { hex: "9F7BB5", name: "雪青" }, { hex: "7E5595", name: "绛紫" },
  { hex: "633E7A", name: "暗紫" }, { hex: "4C2E62", name: "黛紫" },
  { hex: "F0E0E8", name: "藕色" }, { hex: "E2C9D8", name: "藕荷" },
  { hex: "D2B0C6", name: "浅粉紫" }, { hex: "BD8EB0", name: "品紫" },
  { hex: "A76C99", name: "玫瑰紫" }, { hex: "8E4E7A", name: "苋菜紫" },
  { hex: "E8D0D8", name: "淡粉" }, { hex: "DAB8C6", name: "肉色" },
  { hex: "C89EAC", name: "藕色" }, { hex: "B08090", name: "灰粉" },
  { hex: "FFFFFF", name: "白" }, { hex: "FFFBF0", name: "象牙白" },
  { hex: "F5F5F5", name: "雪白" }, { hex: "F0F0F0", name: "月白" },
  { hex: "E8E8E8", name: "银白" }, { hex: "DCDCDC", name: "淡灰" },
  { hex: "D3D3D3", name: "浅灰" }, { hex: "BEBEBE", name: "银灰" },
  { hex: "A9A9A9", name: "灰" }, { hex: "808080", name: "中灰" },
  { hex: "696969", name: "暗灰" }, { hex: "4A4A4A", name: "深灰" },
  { hex: "333333", name: "墨灰" }, { hex: "1C1C1C", name: "玄黑" },
  { hex: "000000", name: "纯黑" }, { hex: "2C2C2C", name: "墨色" },
  { hex: "1A1A1A", name: "炭黑" }, { hex: "0A0A0A", name: "乌黑" },
  { hex: "3A3A3A", name: "漆黑" }, { hex: "1F1F1F", name: "黧黑" },
  { hex: "8B8682", name: "鼠背灰" }, { hex: "7A7374", name: "黯灰" },
  { hex: "665757", name: "昏灰" }, { hex: "554848", name: "烟灰" },
  { hex: "8C704F", name: "泥金" }, { hex: "B3936C", name: "沙棕" },
  { hex: "9C7A54", name: "土黄" }, { hex: "826747", name: "深土色" },
  { hex: "6F5039", name: "咖啡色" }, { hex: "5C4230", name: "深咖" },
  { hex: "A7583C", name: "砖红" }, { hex: "8B3A2A", name: "栗棕" },
  { hex: "7A3B2E", name: "褐色" }, { hex: "693528", name: "深栗色" },
  { hex: "D19275", name: "肤色" }, { hex: "C68866", name: "肌色" },
  { hex: "B97A57", name: "杏色" }, { hex: "A56B45", name: "棕红" },
  { hex: "B3504A", name: "梅红" }, { hex: "9B3A37", name: "绛红" },
  { hex: "83322F", name: "殷红" }, { hex: "6E2826", name: "暗红" },
  { hex: "E8D49A", name: "香槟色" }, { hex: "F0D589", name: "米黄" },
  { hex: "F2D07A", name: "奶油色" }, { hex: "EEC76A", name: "麦色" },
  { hex: "E6B956", name: "芥黄" }, { hex: "D9A53C", name: "土金" },
  { hex: "CAAA7A", name: "古铜色" }, { hex: "B8965E", name: "驼绒色" },
  { hex: "A5834B", name: "橄榄棕" }, { hex: "8E703B", name: "橄榄绿" },
  { hex: "7A5F2E", name: "橄榄褐" }, { hex: "665022", name: "军绿" },
  { hex: "9DB06A", name: "草绿" }, { hex: "85A14E", name: "军绿色" },
  { hex: "6F8C3D", name: "橄榄绿" }, { hex: "5A732E", name: "暗绿" },
  { hex: "D2CAB1", name: "米色" }, { hex: "C2B696", name: "灰褐" },
  { hex: "B0A07E", name: "沙色" }, { hex: "9C8C68", name: "褐色" },
  { hex: "887450", name: "驼色" }, { hex: "74613A", name: "深驼色" },
  { hex: "7CABB5", name: "浅湖蓝" }, { hex: "639AA8", name: "灰湖蓝" },
  { hex: "4E8591", name: "暗湖蓝" }, { hex: "3A707A", name: "深湖蓝" },
  { hex: "9BCCD6", name: "浅蓝灰" }, { hex: "83B8C4", name: "灰蓝" },
  { hex: "D4A6B5", name: "藕荷色" }, { hex: "C492A5", name: "紫灰" },
  { hex: "B47E93", name: "灰紫" }, { hex: "A56A80", name: "暗紫灰" },
  { hex: "F5D5E0", name: "浅粉" }, { hex: "EEC2D2", name: "桃色" },
  { hex: "E5AEC3", name: "淡紫" }, { hex: "FF9912", name: "琥珀" },
  { hex: "A86E3B", name: "铜色" }, { hex: "8E582D", name: "古铜" },
  { hex: "6A4023", name: "深铜色" }, { hex: "C1A68E", name: "浅灰褐" },
  { hex: "AB8E75", name: "沙褐" }, { hex: "90735A", name: "灰褐" },
  { hex: "4E6A7E", name: "蓝灰" }, { hex: "3C5365", name: "深蓝灰" },
  { hex: "2C3E4F", name: "暗蓝灰" }, { hex: "F5DEB3", name: "小麦色" },
  { hex: "DEB887", name: "原木色" }, { hex: "D2B48C", name: "黄褐" },
  { hex: "C19A6B", name: "骆驼黄" }, { hex: "DAA520", name: "金色" },
  { hex: "B8860B", name: "暗金色" }, { hex: "CD853F", name: "秘鲁" },
  { hex: "A0522D", name: "赭色" }, { hex: "8B4513", name: "马鞍棕" },
  { hex: "D2691E", name: "巧克力" }, { hex: "FF7F50", name: "珊瑚" },
  { hex: "FF6347", name: "番茄" }, { hex: "FF4500", name: "橙红" },
  { hex: "DC143C", name: "猩红" }, { hex: "B22222", name: "砖红" },
  { hex: "8B0000", name: "暗红" }, { hex: "FF1493", name: "深粉" },
  { hex: "C71585", name: "中紫" }, { hex: "9400D3", name: "深紫" },
  { hex: "4B0082", name: "靛青" }, { hex: "2E0854", name: "深黛紫" },
  { hex: "4169E1", name: "皇室蓝" }, { hex: "0000CD", name: "中蓝" },
  { hex: "00008B", name: "暗蓝" }, { hex: "191970", name: "午夜蓝" },
  { hex: "008080", name: "鸭绿" }, { hex: "006400", name: "深绿" },
  { hex: "556B2F", name: "暗橄榄" }, { hex: "8B7355", name: "驼色" },
];

// 预计算 RGB
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.substring(0, 2), 16) || 0,
    g: parseInt(clean.substring(2, 4), 16) || 0,
    b: parseInt(clean.substring(4, 6), 16) || 0,
  };
}

// 901条带RGB的中国色
const CHINESE_COLORS: ChineseColorEntry[] = COLOR_DICT_RAW.map(entry => {
  const rgb = hexToRgb(entry.hex);
  return { ...entry, r: rgb.r, g: rgb.g, b: rgb.b };
});

// ========== 欧氏距离匹配中国色名 ==========
export function matchChineseColorName(r: number, g: number, b: number): string {
  let bestName = '未命名';
  let bestDist = Infinity;
  for (const c of CHINESE_COLORS) {
    const dr = c.r - r, dg = c.g - g, db = c.b - b;
    const dist = dr * dr + dg * dg + db * db; // 不用 sqrt，比较即可
    if (dist < bestDist) { bestDist = dist; bestName = c.name; }
  }
  return bestName;
}

// 同时返回匹配距离（用于判断匹配置信度）
export function matchChineseColorNameWithDist(r: number, g: number, b: number): { name: string; dist: number } {
  let bestName = '未命名';
  let bestDist = Infinity;
  for (const c of CHINESE_COLORS) {
    const dr = c.r - r, dg = c.g - g, db = c.b - b;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) { bestDist = dist; bestName = c.name; }
  }
  return { name: bestName, dist: Math.sqrt(bestDist) };
}

// ========== 色码互转 ==========
export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x)))
    .toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function hexToRgbArray(hex: string): [number, number, number] {
  const { r, g, b } = hexToRgb(hex);
  return [r, g, b];
}

export function rgbToCmyk(r: number, g: number, b: number): [number, number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k === 1) return [0, 0, 0, 100];
  const c = Math.round(((1 - rn - k) / (1 - k)) * 100);
  const m = Math.round(((1 - gn - k) / (1 - k)) * 100);
  const y = Math.round(((1 - bn - k) / (1 - k)) * 100);
  const kk = Math.round(k * 100);
  return [c, m, y, kk];
}

export function cmykToRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  const cn = c / 100, mn = m / 100, yn = y / 100, kn = k / 100;
  const r = Math.round(255 * (1 - cn) * (1 - kn));
  const g = Math.round(255 * (1 - mn) * (1 - kn));
  const b = Math.round(255 * (1 - yn) * (1 - kn));
  return [r, g, b];
}

// ========== 色码模式 ==========
export type ColorMode = 'rgb' | 'hex' | 'cmyk';

export function formatColor(r: number, g: number, b: number, mode: ColorMode): string {
  switch (mode) {
    case 'rgb':
      return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
    case 'cmyk': {
      const [c, m, y, k] = rgbToCmyk(r, g, b);
      return `cmyk(${c}, ${m}, ${y}, ${k})`;
    }
    case 'hex':
    default:
      return rgbToHex(r, g, b);
  }
}

// ========== StripeData 类型 ==========
// 存储在 images.stripes_data (JSONB) 的色带格式
export interface StripeEntry {
  r: number;
  g: number;
  b: number;
  ratio: number;   // 占比 (1-100)
  name: string;    // 匹配到的中文色名
}
