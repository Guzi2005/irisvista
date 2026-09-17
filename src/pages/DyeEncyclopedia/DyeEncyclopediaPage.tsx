import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/src/lib/supabase';
import { useColorMode } from '@/src/contexts/ColorModeContext';
import { hexToRgbArray } from '@/src/utils/colorUtils';
import { Navbar } from '@/src/components/Navbar';
import { SectionTitle } from '@/src/components/SectionTitle';
import { ArrowLeft, Info, Layers, Palette, Globe } from 'lucide-react';
import { useIsMobile } from '@/src/lib/useIsMobile';
import * as d3 from 'd3';

// ==================== Types ====================
interface ColorNode {
  id: string;
  type: 'color';
  data: { color_id: number; name: string; hex: string; nativeTib?: string; nativeYi?: string; nativeKor?: string; ethnic: string; description?: string };
  group: number;
}
interface DyeNode {
  id: string;
  type: 'dye';
  data: { dye_id: number; name: string; type: string; colorHex?: string; nativeTib?: string; nativeYi?: string; nativeKor?: string; latin?: string; ethnic: string; desc?: string; craft?: string };
  group: number;
}
type GraphNode = ColorNode | DyeNode;
interface LinkData { source: string; target: string; color: string; }

const DYE_TYPE_COLORS: Record<string, string> = {
  plant: '#639922', mineral: '#378ADD', animal: '#EF9F27',
  gem: '#E86FBB', mixed: '#7F77DD', synthetic: '#888', lichen: '#8B7355', natural: '#A0A0A0'
};
const DYE_TYPE_LABELS: Record<string, string> = {
  plant: '植物', mineral: '矿物', animal: '动物',
  gem: '宝石', mixed: '套染', synthetic: '合成', lichen: '地衣', natural: '天然'
};

function hexToRgb(hex: string) { return { r: parseInt(hex.slice(1,3),16), g: parseInt(hex.slice(3,5),16), b: parseInt(hex.slice(5,7),16) }; }
function luminance(hex: string) { const {r,g,b} = hexToRgb(hex); return (0.299*r+0.587*g+0.114*b)/255; }
function textColorFor(hex: string) { return luminance(hex) > 0.45 ? '#1a1a1a' : '#ffffff'; }

// ==================== Helpers ====================
function shouldShowNativeOnNode(data: any, filters: Set<string>): boolean {
  if (filters.size === 0) return false;
  if (filters.size === 1) {
    const f = [...filters][0];
    if (f === 'tibetan' && data.nativeTib) return true;
    if (f === 'yi' && data.nativeYi) return true;
    if (f === 'korean' && data.nativeKor) return true;
    return false;
  }
  return !!(data.nativeTib || data.nativeYi || data.nativeKor);
}

type SidebarTab = 'overview' | 'legend' | 'ethnic';

// ==================== Component ====================
export const DyeEncyclopediaPage = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<d3.Simulation<any, undefined> | null>(null);
  const hoveredNodeRef = useRef<string | null>(null);
  const allNodeIdsRef = useRef<Set<string>>(new Set());
  const [selectedFilters, setSelectedFilters] = useState<Set<string>>(new Set());
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('overview');
  const [graphStats, setGraphStats] = useState<{ colors: number; dyes: number; links: number } | null>(null);
  const [copyToast, setCopyToast] = useState<{ visible: boolean; text: string; hex: string }>({ visible: false, text: '', hex: '' });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [graphUnlocked, setGraphUnlocked] = useState(false);
  const graphUnlockedRef = useRef(false);
  const { fmt } = useColorMode();
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!isMobile) setSidebarOpen(true);
  }, [isMobile]);

  const updateStats = useCallback((nodes: GraphNode[], links: LinkData[]) => {
    setGraphStats({
      colors: nodes.filter(n => n.type === 'color').length,
      dyes: nodes.filter(n => n.type === 'dye').length,
      links: links.length,
    });
  }, []);

  const buildGraph = useCallback(async () => {
    try {
    const [colorsRes, dyesRes, mapRes] = await Promise.all([
      supabase.from('kg_colors').select('color_id, color_name, hex_code, native_name_tib, native_name_yi, native_name_kor, node_ethnic_id'),
      supabase.from('kg_dyes').select('dye_id, dye_name, dye_type, color_hex, native_name_tib, native_name_yi, native_name_kor, latin_name, description, craft_process'),
      supabase.from('kg_color_dye_map').select('color_id, dye_id'),
    ]);

    const colors = (colorsRes.data || []).map((c: any) => ({
      color_id: c.color_id, name: c.color_name, hex: c.hex_code,
      native_tib: c.native_name_tib, native_name_yi: c.native_name_yi, native_kor: c.native_name_kor || undefined,
      ethnic_id: c.node_ethnic_id ?? 0,
    }));
    const dyes = (dyesRes.data || []).map((d: any) => ({
      dye_id: d.dye_id, dye_name: d.dye_name, dye_type: d.dye_type, color_hex: d.color_hex,
      native_name_tib: d.native_name_tib, native_name_yi: d.native_name_yi, native_kor: d.native_name_kor || null,
      latin_name: d.latin_name,
      ethnic_id: null as number | null,
      description: d.description, craft_process: d.craft_process,
    }));
    const links = (mapRes.data || []).map((m: any) => ({
      color_id: m.color_id, dye_id: m.dye_id,
    }));

    const colorNodes: ColorNode[] = colors.map(c => ({
      id: `c${c.color_id}`, type: 'color',
      data: { color_id: c.color_id, name: c.name, hex: c.hex, nativeTib: c.native_tib || undefined, nativeYi: c.native_name_yi || undefined, nativeKor: c.native_kor || undefined, ethnic: c.ethnic_id === 1 ? 'tibetan' : c.ethnic_id === 2 ? 'yi' : c.ethnic_id === 3 ? 'korean' : 'shared', description: undefined },
      group: c.ethnic_id === 1 ? 0 : c.ethnic_id === 2 ? 1 : c.ethnic_id === 3 ? 2 : 3,
    }));
    const dyeNodes: DyeNode[] = dyes.map(d => ({
      id: `d${d.dye_id}`, type: 'dye',
      data: { dye_id: d.dye_id, name: d.dye_name, type: d.dye_type, colorHex: d.color_hex || undefined, nativeTib: d.native_name_tib || undefined, nativeYi: d.native_name_yi || undefined, nativeKor: d.native_kor || undefined, latin: d.latin_name || undefined, ethnic: 'shared', desc: d.description || undefined, craft: d.craft_process || undefined },
      group: 3,
    }));
    const nodes: GraphNode[] = [...colorNodes, ...dyeNodes];
    const dyeMap = new Map(dyes.map(d => [d.dye_id, d]));
    const linkData: LinkData[] = links.map(l => ({
      source: `c${l.color_id}`, target: `d${l.dye_id}`,
      color: DYE_TYPE_COLORS[dyeMap.get(l.dye_id)?.dye_type || 'plant'],
    }));

    return { nodes, linkData };
    } catch (e) {
      console.warn('[DyeEncyclopedia] DB query failed:', e);
      return { nodes: [], linkData: [] };
    }
  }, []);

  // ==================== D3 Rendering ====================
  useEffect(() => {
    if (!containerRef.current || !svgRef.current) return;
    buildGraph().then(({ nodes, linkData }) => {
      updateStats(nodes, linkData);
      allNodeIdsRef.current = new Set(nodes.map(n => n.id));
      const container = containerRef.current!;
      let W = container.clientWidth;
      if (W === 0) { requestAnimationFrame(() => { renderGraph(container.clientWidth || 900, nodes, linkData); }); }
      else { renderGraph(W, nodes, linkData); }
    });

    function renderGraph(W: number, nodes: GraphNode[], linkData: LinkData[]) {
      const svg = d3.select(svgRef.current!);
      svg.selectAll('*').remove();

      // Stop any previous simulation to prevent "node not found"
      simulationRef.current?.stop();
      simulationRef.current = null;

      // Filter out links whose source/target don't exist in nodes
      const nodeIds = new Set(nodes.map(n => n.id));
      const safeLinks = linkData.filter(l => nodeIds.has(l.source as string) && nodeIds.has(l.target as string));
      if (safeLinks.length < linkData.length) {
        console.warn(`[DyeEncyclopedia] Filtered out ${linkData.length - safeLinks.length} orphan links`);
      }
      const H = containerRef.current!.clientHeight || 800;
      svg.attr('viewBox', [0, 0, W, H]);
      const g = svg.append('g');
      const zoom = d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.3, 4])
        .filter((event) => {
          if (typeof event.type === 'string' && event.type.startsWith('touch')) {
            return graphUnlockedRef.current;
          }
          return !event.button;
        })
        .on('zoom', (e) => g.attr('transform', e.transform));
      svg.call(zoom);
      svg.on('dblclick.zoom', null);

      const groupX = (d: any) => {
        const grp = d.group ?? 3;
        if (grp === 0) return W * 0.18;
        if (grp === 1) return W * 0.40;
        if (grp === 2) return W * 0.64;
        return W * 0.86;
      };

      const simulation = d3.forceSimulation(nodes as any)
        .force('link', d3.forceLink(safeLinks as any).id((d: any) => d.id).distance(100).strength(0.25))
        .force('charge', d3.forceManyBody().strength(-220))
        .force('center', d3.forceCenter(W / 2, H / 2))
        .force('collision', d3.forceCollide().radius((d: any) => d.type === 'color' ? 34 : 44))
        .force('x', d3.forceX((d: any) => groupX(d)).strength(0.06))
        .force('y', d3.forceY(H / 2).strength(0.03));

      simulationRef.current = simulation;

      const link = g.selectAll('.kg-link').data(safeLinks).join('line')
        .attr('class', 'kg-link').attr('stroke', (d: any) => d.color).attr('stroke-opacity', 0.2).attr('stroke-width', 1);

      // Color nodes — circles with color fill
      const colorGroup = g.selectAll('.kg-color-node').data(nodes.filter(n => n.type === 'color')).join('g')
        .attr('class', 'kg-color-node').style('cursor', 'pointer')
        .on('click', (e: any, d: any) => {
          const hex = (d as ColorNode).data.hex;
          const [r, g, b] = hexToRgbArray(hex);
          const formatted = fmt(r, g, b);
          navigator.clipboard.writeText(formatted).then(() => {
            setCopyToast({ visible: true, text: formatted, hex });
            setTimeout(() => setCopyToast({ visible: false, text: '', hex: '' }), 1800);
          });
        });
      colorGroup.append('circle').attr('r', 30).attr('fill', (d: any) => d.data.hex).attr('opacity', 0.1);
      colorGroup.append('circle').attr('r', 24).attr('fill', (d: any) => d.data.hex)
        .attr('stroke', (d: any) => luminance(d.data.hex) > 0.45 ? 'rgba(0,0,0,0.15)' : 'rgba(0,0,0,0.08)').attr('stroke-width', 1.2);
      const hasNative = (d: any) => d.data.nativeTib || d.data.nativeYi || d.data.nativeKor;
      colorGroup.append('text')
        .attr('dy', (d: any) => hasNative(d) ? -3 : 3)
        .attr('fill', (d: any) => textColorFor(d.data.hex))
        .style('font-size', '9.5px').style('font-weight', '500').style('text-anchor', 'middle').style('pointer-events', 'none')
        .text((d: any) => d.data.name.length > 5 ? d.data.name.slice(0,5)+'..' : d.data.name);
      colorGroup.filter((d: any) => hasNative(d)).append('text')
        .attr('dy', 8).attr('fill', (d: any) => textColorFor(d.data.hex))
        .style('font-size', '8.5px').style('text-anchor', 'middle').style('pointer-events', 'none')
        .style('opacity', 0.72)
        .text((d: any) => {
          const n = d.data.nativeTib || d.data.nativeYi || d.data.nativeKor || '';
          return n.length > 10 ? n.slice(0,10)+'..' : n;
        });

      // Dye nodes — white rounded rects with colored stroke
      const dyeGroup = g.selectAll('.kg-dye-node').data(nodes.filter(n => n.type === 'dye')).join('g')
        .attr('class', 'kg-dye-node').style('cursor', 'pointer');
      dyeGroup.append('rect')
        .attr('x', -48)
        .attr('y', (d: any) => shouldShowNativeOnNode(d.data, selectedFilters) ? -16 : -13)
        .attr('width', 96)
        .attr('height', (d: any) => shouldShowNativeOnNode(d.data, selectedFilters) ? 32 : 26)
        .attr('rx', 6).attr('ry', 6)
        .attr('fill', '#ffffff')
        .attr('stroke', (d: any) => DYE_TYPE_COLORS[d.data.type]).attr('stroke-width', 1.5)
        .attr('filter', 'drop-shadow(0 1px 3px rgba(0,0,0,0.08))');
      dyeGroup.append('circle').attr('cx', -38).attr('cy', 0).attr('r', 3.5).attr('fill', (d: any) => DYE_TYPE_COLORS[d.data.type]);
      dyeGroup.append('text')
        .attr('x', 2)
        .attr('dy', (d: any) => shouldShowNativeOnNode(d.data, selectedFilters) ? '-0.4em' : '0.35em')
        .attr('fill', '#36271D')
        .style('font-size', '10px').style('font-weight', '500').style('text-anchor', 'middle')
        .style('dominant-baseline', 'central').style('pointer-events', 'none')
        .text((d: any) => d.data.name.length > 6 ? d.data.name.slice(0,6)+'..' : d.data.name);
      dyeGroup.each(function(d: any) {
        const data = d.data;
        const show = shouldShowNativeOnNode(data, selectedFilters);
        if (!show) return;
        const nativeParts: string[] = [];
        if (data.nativeTib) nativeParts.push(data.nativeTib);
        if (data.nativeYi) nativeParts.push(data.nativeYi);
        if (data.nativeKor) nativeParts.push(data.nativeKor);
        const display = nativeParts.length > 0 ? nativeParts.join(' | ') : '';
        if (!display) return;
        d3.select(this).append('text')
          .attr('x', 2).attr('dy', '0.65em')
          .attr('fill', '#8A987F')
          .style('font-size', '7.5px').style('text-anchor', 'middle')
          .style('dominant-baseline', 'central').style('pointer-events', 'none')
          .text(display.length > 16 ? display.slice(0,16)+'..' : display);
      });

      // ========== Tooltip & Hover ==========
      const tooltip = tooltipRef.current!;
      function showTooltip(event: MouseEvent, node: GraphNode) {
        hoveredNodeRef.current = node.id;
        const d = node.data;
        let html = '';
        if (node.type === 'color') {
          const c = d as ColorNode['data'];
          const ethnicLabel = c.ethnic === 'tibetan' ? '藏族' : c.ethnic === 'yi' ? '彝族' : c.ethnic === 'korean' ? '朝鲜族' : '';
          html += `<div style="font-size:14px;font-weight:600;color:#36271D;margin-bottom:4px"><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${c.hex};margin-right:4px;vertical-align:middle;border:1px solid rgba(0,0,0,.1)"></span>${c.name}</div>`;
          if (c.nativeTib) html += `<div style="font-size:12px;color:#666;margin-bottom:4px">${c.nativeTib}</div>`;
          if (c.nativeYi) html += `<div style="font-size:12px;color:#666;margin-bottom:4px">${c.nativeYi}</div>`;
          if (c.nativeKor) html += `<div style="font-size:12px;color:#666;margin-bottom:4px">${c.nativeKor}</div>`;
          html += `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:#888">Hex</span><span style="color:#36271D">${c.hex}</span></div>`;
          if (ethnicLabel) html += `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:#888">民族</span><span style="color:#36271D">${ethnicLabel}</span></div>`;
          if (c.description) html += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(0,0,0,.06);color:#666;font-size:12px;line-height:1.6">${c.description}</div>`;
        } else {
          const dy = d as DyeNode['data'];
          html += `<div style="font-size:14px;font-weight:600;color:#36271D;margin-bottom:4px">${dy.name}</div>`;
          const nativeStr = [dy.nativeTib, dy.nativeYi, dy.nativeKor].filter(Boolean).join(' / ');
          if (nativeStr) html += `<div style="font-size:12px;color:#666;margin-bottom:8px">${nativeStr}</div>`;
          if (dy.latin) html += `<div style="font-size:12px;color:#8A987F;font-style:italic;margin-bottom:8px">${dy.latin}</div>`;
          const typeColor = DYE_TYPE_COLORS[dy.type] || '#888';
          html += `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:#888">类型</span><span><span style="display:inline-block;font-size:10px;padding:1px 7px;border-radius:4px;background:${typeColor}18;color:${typeColor}">${DYE_TYPE_LABELS[dy.type] || dy.type}</span></span></div>`;
          const ethnicLabel = dy.ethnic === 'tibetan' ? '藏族' : dy.ethnic === 'yi' ? '彝族' : dy.ethnic === 'korean' ? '朝鲜族' : '';
          if (ethnicLabel) html += `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:#888">归属</span><span style="color:#36271D">${ethnicLabel}</span></div>`;
          const connectedColors = linkData
            .filter((l: any) => (l.source.id || l.source) === node.id || (l.target.id || l.target) === node.id)
            .map((l: any) => {
              const otherId = ((l.source.id || l.source) === node.id) ? (l.target.id || l.target) : (l.source.id || l.source);
              const cn = nodes.find(n => n.id === otherId);
              return cn?.type === 'color' ? cn.data : null;
            }).filter(Boolean);
          if (connectedColors.length > 0) {
            html += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(0,0,0,.06);">`;
            html += `<div style="font-size:11px;color:#888;margin-bottom:6px;">可得颜色</div>`;
            connectedColors.slice(0, 8).forEach((c: any) => {
              html += `<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">`;
              html += `<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${c.hex};border:1px solid rgba(0,0,0,.1);flex-shrink:0"></span>`;
              html += `<span style="color:#36271D;font-size:11px">${c.name}</span>`;
              const native = [c.nativeTib, c.nativeYi, c.nativeKor].filter(Boolean).join(' · ');
              if (native) html += `<span style="color:#888;font-size:10px">${native}</span>`;
              html += `</div>`;
            });
            if (connectedColors.length > 8) html += `<div style="color:#999;font-size:10px">... 等${connectedColors.length}种颜色</div>`;
            html += `</div>`;
          }
          if (dy.desc) html += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(0,0,0,.06);color:#666;font-size:12px">${dy.desc}</div>`;
          if (dy.craft) html += `<div style="margin-top:4px;font-size:12px;color:#666">工艺：${dy.craft}</div>`;
        }
        tooltip.innerHTML = html;
        tooltip.style.opacity = '1';
        const pad = 16; let x = event.clientX + pad; let y = event.clientY + pad;
        const rect = tooltip.getBoundingClientRect();
        if (x + rect.width > window.innerWidth - pad) x = event.clientX - rect.width - pad;
        if (y + rect.height > window.innerHeight - pad) y = event.clientY - rect.height - pad;
        tooltip.style.left = x + 'px'; tooltip.style.top = y + 'px';

        // BFS distance for progressive fade
        const adj = new Map<string, string[]>();
        linkData.forEach((l: any) => {
          const s = l.source.id || l.source, t = l.target.id || l.target;
          if (!adj.has(s)) adj.set(s, []);
          if (!adj.has(t)) adj.set(t, []);
          adj.get(s)!.push(t); adj.get(t)!.push(s);
        });
        const dist = new Map<string, number>();
        const q: [string, number][] = [[node.id, 0]];
        const visited = new Set<string>([node.id]);
        while (q.length > 0) {
          const [cur, d] = q.shift()!;
          dist.set(cur, d);
          for (const nb of adj.get(cur) || []) {
            if (!visited.has(nb)) { visited.add(nb); q.push([nb, d + 1]); }
          }
        }
        const hoveredId = node.id;
        const hasSelection = selectedFilters.size > 0;
        // Build filter match sets (same logic as filter effect + hideTooltip)
        const directMatchIds = new Set<string>();
        const indirectMatchIds = new Set<string>();
        if (hasSelection) {
          const allNodes = svg.selectAll<SVGGElement, any>('.kg-color-node, .kg-dye-node');
          allNodes.data().forEach((n: any) => {
            if (selectedFilters.has(n.data.ethnic)) directMatchIds.add(n.id);
          });
          linkData.forEach((l: any) => {
            const s = l.source.id || l.source, t = l.target.id || l.target;
            const sDirect = directMatchIds.has(s);
            const tDirect = directMatchIds.has(t);
            if (sDirect && !tDirect) indirectMatchIds.add(t);
            if (tDirect && !sDirect) indirectMatchIds.add(s);
          });
        }
        const isFilterMatch = (id: string) => directMatchIds.has(id) || indirectMatchIds.has(id);

        const nodeOpacity = (id: string) => {
          if (hoveredId === id) return 1;
          if (hasSelection && !isFilterMatch(id)) return 0.04;
          if (dist.has(id)) {
            const d = dist.get(id)!;
            if (d <= 1) return 1;
            if (d === 2) return 0.55;
            if (d === 3) return 0.25;
            return 0.05;
          }
          if (hasSelection) return 0.04;
          return 0.05;
        };
        colorGroup.transition().duration(150).style('opacity', (n: any) => nodeOpacity(n.id));
        dyeGroup.transition().duration(150).style('opacity', (n: any) => nodeOpacity(n.id));
        link.transition().duration(150)
          .attr('stroke-opacity', (l: any) => {
            const s = l.source.id || l.source, t = l.target.id || l.target;
            if (s === node.id || t === node.id) return 0.85;
            if (hasSelection && (!isFilterMatch(s) || !isFilterMatch(t))) return 0.015;
            if (dist.has(s) && dist.get(s)! <= 1 && dist.has(t) && dist.get(t)! <= 1) return 0.5;
            if (hasSelection) return 0.015;
            return 0.02;
          })
          .attr('stroke-width', (l: any) => (l.source.id||l.source)===node.id||(l.target.id||l.target)===node.id ? 2.5 : 1);
      }
      function hideTooltip() {
        hoveredNodeRef.current = null;
        tooltip.style.opacity = '0';
        const svg = d3.select(svgRef.current);
        const allNodes = svg.selectAll<SVGGElement, any>('.kg-color-node, .kg-dye-node');
        const allLinks = svg.selectAll<SVGLineElement, any>('.kg-link');
        if (allNodes.empty()) return;
        if (selectedFilters.size === 0) {
          allNodes.transition().duration(200).style('opacity', 1);
          allLinks.transition().duration(200).attr('stroke-opacity', 0.2).attr('stroke-width', 1);
          return;
        }
        const directMatchIds = new Set<string>();
        const indirectMatchIds = new Set<string>();
        allNodes.data().forEach((n: any) => {
          let matchAll = true;
          for (const f of selectedFilters) { if (n.data.ethnic !== f) { matchAll = false; break; } }
          if (matchAll) directMatchIds.add(n.id);
        });
        // Propagate to shared nodes via links
        allLinks.data().forEach((l: any) => {
          const s = l.source.id || l.source;
          const t = l.target.id || l.target;
          const sDirect = directMatchIds.has(s);
          const tDirect = directMatchIds.has(t);
          if (sDirect && !tDirect) indirectMatchIds.add(t);
          if (tDirect && !sDirect) indirectMatchIds.add(s);
        });
        const allMatchIds = new Set([...directMatchIds, ...indirectMatchIds]);
        allNodes.transition().duration(200).style('opacity', (n: any) => {
          if (directMatchIds.has(n.id)) return 1;
          if (indirectMatchIds.has(n.id)) return 0.55;
          return 0.04;
        });
        allLinks.transition().duration(200)
          .attr('stroke-opacity', (l: any) => {
            const s = l.source.id || l.source, t = l.target.id || l.target;
            const sMatch = allMatchIds.has(s);
            const tMatch = allMatchIds.has(t);
            if (sMatch && tMatch) {
              const bothDirect = directMatchIds.has(s) && directMatchIds.has(t);
              return bothDirect ? 0.7 : 0.35;
            }
            return 0.015;
          })
          .attr('stroke-width', (l: any) => {
            const s = l.source.id || l.source, t = l.target.id || l.target;
            if (allMatchIds.has(s) && allMatchIds.has(t)) return 1.5;
            return 1;
          });
      }
      colorGroup.on('mouseenter', function(e,d){showTooltip(e as any,d as any);}).on('mouseleave', hideTooltip)
        .call(d3.drag<SVGGElement,any>().on('start',(e,d)=>{if(!e.active)simulation.alphaTarget(0.3).restart();d.fx=d.x;d.fy=d.y;}).on('drag',(e,d)=>{d.fx=e.x;d.fy=e.y;}).on('end',(e,d)=>{if(!e.active)simulation.alphaTarget(0);d.fx=null;d.fy=null;}));
      dyeGroup.on('mouseenter', function(e,d){showTooltip(e as any,d as any);}).on('mouseleave', hideTooltip)
        .call(d3.drag<SVGGElement,any>().on('start',(e,d)=>{if(!e.active)simulation.alphaTarget(0.3).restart();d.fx=d.x;d.fy=d.y;}).on('drag',(e,d)=>{d.fx=e.x;d.fy=e.y;}).on('end',(e,d)=>{if(!e.active)simulation.alphaTarget(0);d.fx=null;d.fy=null;}));
      simulation.on('tick', () => {
        link.attr('x1',(d:any)=>d.source.x).attr('y1',(d:any)=>d.source.y).attr('x2',(d:any)=>d.target.x).attr('y2',(d:any)=>d.target.y);
        colorGroup.attr('transform',(d:any)=>`translate(${d.x},${d.y})`);
        dyeGroup.attr('transform',(d:any)=>`translate(${d.x},${d.y})`);
      });
    }

    return () => { simulationRef.current?.stop(); };
  }, [buildGraph, updateStats]);

  // Filter effect
  useEffect(() => {
    const svg = d3.select(svgRef.current);
    const allNodes = svg.selectAll<SVGGElement, any>('.kg-color-node, .kg-dye-node');
    const allLinks = svg.selectAll<SVGLineElement, any>('.kg-link');
    if (allNodes.empty()) return;

    const hoveredId = hoveredNodeRef.current;
    if (selectedFilters.size === 0 && !hoveredId) {
      allNodes.transition().duration(300).style('opacity', 1);
      allLinks.transition().duration(300).attr('stroke-opacity', 0.2).attr('stroke-width', 1);
      return;
    }

    const adj = new Map<string, string[]>();
    allLinks.data().forEach((l: any) => {
      const s = l.source.id || l.source, t = l.target.id || l.target;
      if (!adj.has(s)) adj.set(s, []);
      if (!adj.has(t)) adj.set(t, []);
      adj.get(s)!.push(t); adj.get(t)!.push(s);
    });
    const dist = new Map<string, number>();
    if (hoveredId && adj.has(hoveredId)) {
      const q: [string, number][] = [[hoveredId, 0]];
      const visited = new Set<string>([hoveredId]);
      while (q.length > 0) {
        const [cur, d] = q.shift()!;
        dist.set(cur, d);
        for (const nb of adj.get(cur) || []) {
          if (!visited.has(nb)) { visited.add(nb); q.push([nb, d + 1]); }
        }
      }
    }
    // Build filter match sets with two tiers:
    //   directMatchIds — nodes whose ethnic exactly matches selected filters
    //   indirectMatchIds — shared nodes connected via links to direct-match nodes
    const directMatchIds = new Set<string>();
    const indirectMatchIds = new Set<string>();
    if (selectedFilters.size > 0) {
      allNodes.data().forEach((n: any) => {
        if (selectedFilters.has(n.data.ethnic)) directMatchIds.add(n.id);
      });
      // Propagate: any shared/other node linked to a direct-match node is indirect
      allLinks.data().forEach((l: any) => {
        const s = l.source.id || l.source;
        const t = l.target.id || l.target;
        const sDirect = directMatchIds.has(s);
        const tDirect = directMatchIds.has(t);
        if (sDirect && !tDirect) indirectMatchIds.add(t);
        if (tDirect && !sDirect) indirectMatchIds.add(s);
      });
    }
    const hasFilter = selectedFilters.size > 0;

    allNodes.transition().duration(300).style('opacity', (n: any) => {
      const id = n.id;
      // When filter is active, hover only highlights within filtered nodes
      if (hasFilter && hoveredId && dist.has(id)) {
        if (!directMatchIds.has(id) && !indirectMatchIds.has(id)) return 0.04;
        const d = dist.get(id)!;
        if (d <= 1) return 1;
        if (d === 2) return 0.55;
        if (d === 3) return 0.25;
        return 0.05;
      }
      // Direct ethnic match: full highlight
      if (hasFilter && directMatchIds.has(id)) return 1;
      // Indirect (shared via links): secondary highlight — dimmer but clearly visible
      if (hasFilter && indirectMatchIds.has(id)) return 0.55;
      if (hoveredId && dist.has(id)) {
        const d = dist.get(id)!;
        if (d <= 1) return 1;
        if (d === 2) return 0.55;
        if (d === 3) return 0.25;
        return 0.05;
      }
      if (hasFilter) return 0.04;
      return 0.05;
    });
    const allMatchIds = new Set([...directMatchIds, ...indirectMatchIds]);
    allLinks.transition().duration(300)
      .attr('stroke-opacity', (l: any) => {
        const s = l.source.id || l.source, t = l.target.id || l.target;
        const sMatch = allMatchIds.has(s);
        const tMatch = allMatchIds.has(t);
        if (hasFilter && sMatch && tMatch) {
          // Both direct → full; one direct + one indirect → medium; both indirect → lighter
          const bothDirect = directMatchIds.has(s) && directMatchIds.has(t);
          if (bothDirect) return 0.7;
          return 0.35;
        }
        if (hoveredId && (s === hoveredId || t === hoveredId)) return 0.85;
        if (hoveredId && dist.has(s) && dist.get(s)! <= 1 && dist.has(t) && dist.get(t)! <= 1) return 0.5;
        if (hasFilter) return 0.015;
        return 0.02;
      })
      .attr('stroke-width', (l: any) => {
        const s = l.source.id || l.source, t = l.target.id || l.target;
        if (hoveredId && (s === hoveredId || t === hoveredId)) return 2.5;
        return 1;
      });
  }, [selectedFilters]);

  // ==================== UI helpers ====================
  const filterOptions = [
    { key: 'tibetan', label: '藏族', color: '#c47a38' },
    { key: 'yi', label: '彝族', color: '#c0392b' },
    { key: 'korean', label: '朝鲜族', color: '#b8860b' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-iris-secondary/10">
      <Navbar onOpenAuth={() => {}} />

      {/* Breadcrumb bar */}
      <div className="px-6 md:px-12 pt-24 pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/?scrollTo=quick-entry" className="inline-flex items-center gap-2 text-iris-dark-brown/50 hover:text-iris-primary text-sm transition-colors shrink-0">
              <ArrowLeft size={16} /> 返回
            </Link>
            <span className="text-iris-dark-brown/20 hidden sm:inline">|</span>
            <span className="text-iris-dark-brown/70 font-medium tracking-wide truncate">染料百科</span>
          </div>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="flex items-center gap-1.5 text-xs text-iris-dark-brown/50 hover:text-iris-primary transition-colors"
          >
            <Layers size={14} />
            {sidebarOpen ? '收起面板' : '展开面板'}
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex min-h-0">
        {/* Sidebar */}
        {sidebarOpen && (
          <aside className="fixed md:static inset-y-0 left-0 z-40 w-[min(320px,88vw)] md:w-[320px] shrink-0 border-r border-iris-secondary/30 flex flex-col bg-white/95 md:bg-white/80 backdrop-blur-sm overflow-y-auto md:ml-12 rounded-none md:rounded-l-xl shadow-sm pt-16 md:pt-0">
            {/* Tabs */}
            <div className="flex border-b border-iris-secondary/20 shrink-0">
              {[
                { key: 'overview' as SidebarTab, label: '概览', icon: <Info size={14} /> },
                { key: 'legend' as SidebarTab, label: '图例', icon: <Palette size={14} /> },
                { key: 'ethnic' as SidebarTab, label: '民族', icon: <Globe size={14} /> },
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setSidebarTab(tab.key)}
                  className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-all ${
                    sidebarTab === tab.key
                      ? 'text-iris-primary border-b-2 border-iris-primary bg-iris-primary/[0.04]'
                      : 'text-iris-dark-brown/40 hover:text-iris-dark-brown/60'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-5 space-y-5 flex-1">
              {/* Overview */}
              {sidebarTab === 'overview' && (
                <>
                  <div>
                    <h3 className="text-xs font-semibold text-iris-dark-brown/60 uppercase tracking-wider mb-3">知识图谱</h3>
                    <p className="text-xs text-iris-dark-brown/50 leading-relaxed">
                      展示三族传统植物染料的色彩体系。圆形节点为颜色，矩形节点为染料原料，
                      连线表示"此颜色可由该染料制成"。悬浮节点查看详细信息。
                    </p>
                  </div>

                  {graphStats && (
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: '颜色', value: graphStats.colors, color: '#639922' },
                        { label: '染料', value: graphStats.dyes, color: '#378ADD' },
                        { label: '关联', value: graphStats.links, color: '#888' },
                      ].map(s => (
                        <div key={s.label} className="bg-iris-secondary/10 rounded-lg p-3 text-center border border-iris-secondary/20">
                          <div className="text-lg font-bold" style={{ color: s.color }}>{s.value}</div>
                          <div className="text-[10px] text-iris-dark-brown/50 mt-0.5">{s.label}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <h3 className="text-xs font-semibold text-iris-dark-brown/60 uppercase tracking-wider mb-3">筛选</h3>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => setSelectedFilters(new Set())}
                        className={`px-2.5 py-1 text-[11px] font-medium transition-all border ${
                          selectedFilters.size === 0
                            ? 'bg-iris-primary/10 border-iris-primary/30 text-iris-primary'
                            : 'border-iris-secondary/30 text-iris-dark-brown/50 hover:border-iris-primary/30 hover:text-iris-dark-brown/70'
                        }`}
                      >
                        全部
                      </button>
                      {filterOptions.map(btn => {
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
                            className={`px-2.5 py-1 text-[11px] font-medium transition-all border ${
                              isSelected
                                ? 'bg-iris-primary/10 border-iris-primary/30 text-iris-primary'
                                : 'border-iris-secondary/30 text-iris-dark-brown/50 hover:border-iris-primary/30 hover:text-iris-dark-brown/70'
                            }`}
                          >
                            <span className="inline-block w-1.5 h-1.5 mr-1.5" style={{ background: btn.color }} />
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-iris-primary/5 rounded-lg p-3.5 border border-iris-primary/10">
                    <div className="flex items-start gap-2">
                      <Info size={14} className="text-iris-primary/50 mt-0.5 shrink-0" />
                      <div className="text-[11px] text-iris-dark-brown/50 leading-relaxed space-y-1">
                        <p><strong className="text-iris-dark-brown/70">滚轮</strong> 缩放图谱</p>
                        <p><strong className="text-iris-dark-brown/70">拖拽节点</strong> 调整布局</p>
                        <p><strong className="text-iris-dark-brown/70">悬浮节点</strong> 查看详情并高亮关联路径</p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Legend */}
              {sidebarTab === 'legend' && (
                <>
                  <div>
                    <h3 className="text-xs font-semibold text-iris-dark-brown/60 uppercase tracking-wider mb-3">染料类型图例</h3>
                    <div className="space-y-2">
                      {[
                        { key: 'plant', label: '植物染料', desc: '根、茎、叶、花、果提取色素', color: '#639922' },
                        { key: 'mineral', label: '矿物染料', desc: '矿石研磨入胶/漆调和', color: '#378ADD' },
                        { key: 'animal', label: '动物染料', desc: '虫体分泌物或腺体提取物', color: '#EF9F27' },
                        { key: 'lichen', label: '地衣染料', desc: '高地地衣磨粉媒染', color: '#8B7355' },
                        { key: 'mixed', label: '套染/复合', desc: '多种染料叠染产生新色', color: '#7F77DD' },
                        { key: 'synthetic', label: '合成/烟炱', desc: '锅底烟炱等人工来源', color: '#888' },
                      ].map(item => (
                        <div key={item.key} className="flex items-start gap-3 p-3 rounded-lg"
                          style={{ backgroundColor: item.color }}>
                          <div className="flex-1">
                            <div className="text-xs text-white/90 font-semibold">{item.label}</div>
                            <div className="text-[11px] text-white/60 mt-0.5">{item.desc}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-iris-dark-brown/60 uppercase tracking-wider mb-3 mt-6">节点形状</h3>
                    <div className="space-y-2">
                      <div className="flex items-center gap-3 p-2 rounded-md bg-iris-secondary/10 border border-iris-secondary/20">
                        <span className="w-6 h-6 rounded-full shrink-0 border border-iris-dark-brown/20 flex items-center justify-center" style={{ background: '#b03020' }} />
                        <div>
                          <div className="text-xs text-iris-dark-brown/70">颜色节点</div>
                          <div className="text-[11px] text-iris-dark-brown/50">圆形，填充为实际色值</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 p-2 rounded-md bg-iris-secondary/10 border border-iris-secondary/20">
                        <span className="w-6 h-4 rounded shrink-0 bg-white border flex items-center justify-center" style={{ borderColor: '#639922' }} />
                        <div>
                          <div className="text-xs text-iris-dark-brown/70">染料节点</div>
                          <div className="text-[11px] text-iris-dark-brown/50">圆角矩形白底，边框色标识类型</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Ethnic */}
              {sidebarTab === 'ethnic' && (
                <>
                  {[
                    {
                      color: '#c47a38', title: '藏族 · 五彩哈达',
                      desc: '哈达五色对应藏传佛教五行：蓝（天/空）、白（云）、黄（地/土）、绿（水/江）、红（火/神灵）。邦典（围裙）是藏族最具代表性的染织品。',
                      chips: [
                        { ch: 'སྔོན་པོ', nm: '蓝', bg: '#1a3a68' },
                        { ch: 'དཀར་པོ', nm: '白', bg: '#2a2520' },
                        { ch: 'སེར་པོ', nm: '黄', bg: '#b87a10' },
                        { ch: 'ལྗང་ཁུ', nm: '绿', bg: '#387048' },
                        { ch: 'དམར་པོ', nm: '红', bg: '#9e2a2a' },
                      ],
                    },
                    {
                      color: '#c0392b', title: '彝族 · 三色体系',
                      desc: '彝族尚黑、崇红、敬黄。黑色代表土地与高贵，红色代表勇敢与火/太阳，黄色代表人类与富裕。百褶裙、查尔瓦是最典型的染织载体。',
                      largeChips: [
                        { ch: 'ꁰ', meaning: '高贵', bg: '#1a1a1a' },
                        { ch: 'ꀄ', meaning: '勇敢', bg: '#b83020' },
                        { ch: 'ꐖ', meaning: '富裕', bg: '#c88010' },
                      ],
                    },
                    {
                      color: '#b8860b', title: '朝鲜族 · 오방색',
                      desc: '五方色（오방색）源于阴阳五行：青（东/木）、赤（南/火）、黄（中央/土）、白（西/金）、黑（北/水）。贯穿韩服配色与宫廷礼制。',
                      chips: [
                        { ch: '청', nm: '青蓝', sub: '东·木', bg: '#1a3868' },
                        { ch: '적', nm: '赤红', sub: '南·火', bg: '#a82818' },
                        { ch: '황', nm: '黄', sub: '中央·土', bg: '#d0a010' },
                        { ch: '백', nm: '白', sub: '西·金', bg: '#2a2520' },
                        { ch: '흑', nm: '黑', sub: '北·水', bg: '#1a1a1a' },
                      ],
                    },
                  ].map((eth, idx) => (
                    <div key={idx} className="rounded-lg p-4 bg-white border border-iris-secondary/20">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="w-2 h-2 rounded-full" style={{ background: eth.color }} />
                        <h3 className="text-sm font-semibold text-iris-dark-brown/80">{eth.title}</h3>
                      </div>
                      <p className="text-[11px] text-iris-dark-brown/50 mb-3 leading-relaxed">{eth.desc}</p>
                      <div className="flex gap-1.5">
                        {'chips' in eth && eth.chips?.map((c: any) => (
                          <div key={c.nm} className="flex-1 rounded px-1.5 py-1.5 text-center" style={{ background: c.bg }}>
                            <div className="text-[10px] font-bold text-white/80">{c.ch}</div>
                            <div className="text-[9px] text-white/50">{c.nm}</div>
                            {c.sub && <div className="text-[8px] text-white/40">{c.sub}</div>}
                          </div>
                        ))}
                        {'largeChips' in eth && eth.largeChips?.map((c: any) => (
                          <div key={c.ch} className="flex-1 rounded-lg p-2 text-center" style={{ background: c.bg }}>
                            <div className="text-lg font-bold text-white/80">{c.ch}</div>
                            <div className="text-[9px] text-white/50 mt-0.5">{c.meaning}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </aside>
        )}

        {/* Graph area */}
        <main
          ref={containerRef}
          className={`flex-1 min-w-0 relative min-h-[60vh] ${sidebarOpen ? '' : 'ml-0 md:ml-12'} ${graphUnlocked ? 'touch-none' : 'touch-pan-y'}`}
        >
          <svg ref={svgRef} className={`absolute inset-0 w-full h-full ${!graphUnlocked ? 'max-md:pointer-events-none' : ''}`} />

          {isMobile && !graphUnlocked && (
            <button
              type="button"
              onClick={() => {
                graphUnlockedRef.current = true;
                setGraphUnlocked(true);
              }}
              className="absolute inset-x-4 bottom-6 z-10 rounded-full bg-iris-dark-brown/85 text-white text-[12px] tracking-widest py-3"
            >
              点按探索图谱 · 解锁后可拖拽缩放
            </button>
          )}

          {isMobile && graphUnlocked && (
            <button
              type="button"
              onClick={() => {
                graphUnlockedRef.current = false;
                setGraphUnlocked(false);
              }}
              className="absolute top-3 right-3 z-10 rounded-full bg-white/90 text-iris-dark-brown text-[11px] px-3 py-1.5 shadow"
            >
              退出探索
            </button>
          )}

          {/* Tooltip */}
          <div
            ref={tooltipRef}
            className="fixed pointer-events-none z-50 opacity-0 transition-opacity duration-150"
            style={{
              background: '#fff',
              border: '1px solid rgba(0,0,0,.08)',
              borderRadius: 10,
              padding: '14px 16px',
              maxWidth: 320,
              fontSize: '12.5px',
              lineHeight: 1.7,
              color: '#36271D',
              boxShadow: '0 8px 32px rgba(0,0,0,.12)',
            }}
          />

          {/* Copy toast */}
          <div
            className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] px-5 py-2.5 rounded-full transition-all duration-300 pointer-events-none ${
              copyToast.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
            }`}
            style={{
              background: `${copyToast.hex}dd`,
              color: textColorFor(copyToast.hex || '#fff'),
              boxShadow: `0 4px 20px ${copyToast.hex}44`,
            }}
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              复制成功 · {copyToast.text}
            </div>
          </div>

          {/* Floating ethnic panel */}
          {selectedFilters.size === 1 && (
            <div className="absolute top-4 right-4 transition-all duration-300 z-10"
              style={{
                background: '#fff',
                border: '1px solid rgba(0,0,0,.08)',
                borderRadius: 10,
                padding: '14px 18px',
                maxWidth: 260,
                boxShadow: '0 4px 20px rgba(0,0,0,.08)',
              }}
            >
              {(selectedFilters.has('tibetan') || selectedFilters.has('yi') || selectedFilters.has('korean')) && (
                (() => {
                  const eth = selectedFilters.has('tibetan')
                    ? { title: '藏族 · 五彩哈达', chips: [{ ch: 'སྔོན་པོ', nm: '蓝', bg: '#1a3a68' },{ ch: 'དཀར་པོ', nm: '白', bg: '#2a2520' },{ ch: 'སེར་པོ', nm: '黄', bg: '#b87a10' },{ ch: 'ལྗང་ཁུ', nm: '绿', bg: '#387048' },{ ch: 'དམར་པོ', nm: '红', bg: '#9e2a2a' }] }
                    : selectedFilters.has('yi')
                    ? { title: '彝族 · 三色体系', largeChips: [{ ch: 'ꁰ', label: '黑', bg: '#1a1a1a' },{ ch: 'ꀄ', label: '红', bg: '#b83020' },{ ch: 'ꐖ', label: '黄', bg: '#c88010' }] }
                    : { title: '朝鲜族 · 오방색', chips: [{ ch: '청', nm: '青蓝', bg: '#1a3868' },{ ch: '적', nm: '赤红', bg: '#a82818' },{ ch: '황', nm: '黄', bg: '#d0a010' },{ ch: '백', nm: '白', bg: '#2a2520' },{ ch: '흑', nm: '黑', bg: '#1a1a1a' }] };
                  return (
                    <>
                      <h3 className="text-sm font-semibold mb-2 text-iris-dark-brown/80">{eth.title}</h3>
                      <div className="flex gap-1 flex-wrap">
                        {'chips' in eth && eth.chips?.map((c: any) => (
                          <div key={c.nm} className="rounded px-2 py-1 text-center" style={{ background: c.bg }}>
                            <div className="text-[10px] font-bold" style={{ color: luminance(c.bg) > 0.45 ? '#1a1a1a' : '#fff' }}>{c.ch}</div>
                            <div className="text-[9px]" style={{ color: luminance(c.bg) > 0.45 ? '#1a1a1a80' : '#ffffff80' }}>{c.nm}</div>
                          </div>
                        ))}
                        {'largeChips' in eth && eth.largeChips?.map((c: any) => (
                          <div key={c.ch} className="w-16 rounded-lg p-1.5 text-center" style={{ background: c.bg }}>
                            <div className="text-xl font-bold" style={{ color: luminance(c.bg) > 0.45 ? '#1a1a1a' : '#fff' }}>{c.ch}</div>
                            <div className="text-[9px]" style={{ color: luminance(c.bg) > 0.45 ? '#1a1a1a80' : '#ffffff80' }}>{c.label}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
