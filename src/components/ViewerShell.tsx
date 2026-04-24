import { BadgeCheck, Cuboid, Maximize2, ScanSearch } from 'lucide-react';
import { NormalViewer } from './NormalViewer';
import { PanoramaViewer } from './PanoramaViewer';
import type { ImageItem, ViewerMode } from '../lib/types';

type ViewerShellProps = {
  image: ImageItem;
  mode: ViewerMode;
  onModeChange: (mode: ViewerMode) => void;
};

export function ViewerShell({ image, mode, onModeChange }: ViewerShellProps) {
  return (
    <main className="viewer-shell">
      <header className="viewer-toolbar">
        <div>
          <span className="eyebrow">{image.source}</span>
          <h1>{image.title}</h1>
        </div>
        <div className="toolbar-actions">
          <div className="segmented toolbar-segmented">
            <button type="button" className={mode === 'normal' ? 'active' : ''} onClick={() => onModeChange('normal')}>
              <Maximize2 size={16} />
              <span>Normal</span>
            </button>
            <button
              type="button"
              className={mode === 'panorama' ? 'active' : ''}
              onClick={() => onModeChange('panorama')}
            >
              <Cuboid size={16} />
              <span>Panorama</span>
            </button>
          </div>
        </div>
      </header>

      <section className="viewer-canvas">
        {mode === 'panorama' ? (
          <PanoramaViewer src={image.url} />
        ) : (
          <NormalViewer src={image.url} title={image.title} />
        )}
      </section>

      <footer className="viewer-status">
        <span>
          <BadgeCheck size={16} />
          {image.mode === 'panorama' ? 'Panorama-ready source' : 'Standard image source'}
        </span>
        <span>
          <ScanSearch size={16} />
          {mode === 'panorama' ? 'Sphere projection active' : 'Pan and zoom active'}
        </span>
      </footer>
    </main>
  );
}
