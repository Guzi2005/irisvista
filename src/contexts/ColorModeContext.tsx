import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import type { ColorMode } from '../utils/colorUtils';
import { formatColor } from '../utils/colorUtils';

const STORAGE_KEY = 'irisvista_color_mode';

interface ColorModeContextType {
  mode: ColorMode;
  setMode: (m: ColorMode) => void;
  cycleMode: () => void;
  fmt: (r: number, g: number, b: number) => string;
  modeLabel: string;
}

const MODE_LABELS: Record<ColorMode, string> = {
  hex: 'HEX',
  rgb: 'RGB',
  cmyk: 'CMYK',
};

const MODE_ORDER: ColorMode[] = ['hex', 'rgb', 'cmyk'];

const ColorModeContext = createContext<ColorModeContextType>({
  mode: 'hex',
  setMode: () => {},
  cycleMode: () => {},
  fmt: () => '',
  modeLabel: 'HEX',
});

export function ColorModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ColorMode>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'rgb' || stored === 'cmyk' || stored === 'hex') return stored;
    } catch {}
    return 'hex';
  });

  const setMode = useCallback((m: ColorMode) => {
    setModeState(m);
    try { localStorage.setItem(STORAGE_KEY, m); } catch {}
  }, []);

  const cycleMode = useCallback(() => {
    setModeState(prev => {
      const idx = MODE_ORDER.indexOf(prev);
      const next = MODE_ORDER[(idx + 1) % MODE_ORDER.length];
      try { localStorage.setItem(STORAGE_KEY, next); } catch {}
      return next;
    });
  }, []);

  const fmt = useCallback(
    (r: number, g: number, b: number) => formatColor(r, g, b, mode),
    [mode],
  );

  return (
    <ColorModeContext.Provider value={{ mode, setMode, cycleMode, fmt, modeLabel: MODE_LABELS[mode] }}>
      {children}
    </ColorModeContext.Provider>
  );
}

export function useColorMode() {
  return useContext(ColorModeContext);
}
