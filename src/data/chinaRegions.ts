import raw from './china-pc.json';

export type ChinaRegion = {
  region_id: number;
  region_name: string;
  parent_region_id: number | null;
};

const MUNICIPALITIES = new Set(['北京市', '天津市', '上海市', '重庆市']);

function buildChinaRegions(): ChinaRegion[] {
  const list: ChinaRegion[] = [];
  let id = 100000;
  for (const [province, children] of Object.entries(raw as Record<string, string[]>)) {
    const provinceId = id++;
    list.push({ region_id: provinceId, region_name: province, parent_region_id: null });
    if (MUNICIPALITIES.has(province)) {
      const cityId = id++;
      list.push({ region_id: cityId, region_name: province, parent_region_id: provinceId });
      for (const district of children) {
        list.push({ region_id: id++, region_name: district, parent_region_id: cityId });
      }
    } else {
      for (const city of children) {
        list.push({ region_id: id++, region_name: city, parent_region_id: provinceId });
      }
    }
  }
  return list;
}

export const CHINA_REGIONS: ChinaRegion[] = buildChinaRegions();

export function findChinaRegionByName(name: string): ChinaRegion | undefined {
  const compact = name.replace(/市$|省$|自治区$|特别行政区$/, '');
  return CHINA_REGIONS.find((r) => r.region_name === name)
    || CHINA_REGIONS.find((r) => r.region_name.replace(/市$/, '') === compact);
}
