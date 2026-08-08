/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { HomePage } from './pages/Home/HomePage';
import { DetailPage } from './pages/Detail/DetailPage';
import { PaletteLibraryPage } from './pages/PaletteLibrary/PaletteLibraryPage';
import { DyeEncyclopediaPage } from './pages/DyeEncyclopedia/DyeEncyclopediaPage';
import { ExpertReviewsPage } from './pages/ExpertReviews/ExpertReviewsPage';
import { PaletteMakerPage } from './pages/PaletteMakerNew/PaletteMakerPage';
import { PaletteMakerPage as PaletteMakerLegacyPage } from './pages/PaletteMaker/PaletteMakerPage';
import { GarmentGalleryPage } from './pages/GarmentGallery/GarmentGalleryPage';
import { ColorSpectrumPage } from './pages/ColorSpectrum/ColorSpectrumPage';
import { AuthProvider } from './contexts/AuthContext';
import { ColorModeProvider } from './contexts/ColorModeContext';

export default function App() {
  return (
    <AuthProvider>
    <ColorModeProvider>
      <Router>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/image/:id" element={<DetailPage />} />
          <Route path="/palette-library" element={<PaletteLibraryPage />} />
          <Route path="/dye-encyclopedia" element={<DyeEncyclopediaPage />} />
          <Route path="/expert-reviews" element={<ExpertReviewsPage />} />
          <Route path="/iris-loom" element={<PaletteMakerPage />} />
          <Route path="/iris-loom-legacy" element={<PaletteMakerLegacyPage />} />
          <Route path="/garment/:id" element={<GarmentGalleryPage />} />
          <Route path="/color-spectrum" element={<ColorSpectrumPage />} />
        </Routes>
      </Router>
    </ColorModeProvider>
    </AuthProvider>
  );
}
