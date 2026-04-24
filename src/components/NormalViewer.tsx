import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useState } from 'react';

type NormalViewerProps = {
  src: string;
  title: string;
};

export function NormalViewer({ src, title }: NormalViewerProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);

  return (
    <div className="normal-viewer">
      <div
        className={`normal-stage ${dragStart ? 'is-dragging' : ''}`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragStart({ x: event.clientX, y: event.clientY, offsetX: offset.x, offsetY: offset.y });
        }}
        onPointerMove={(event) => {
          if (!dragStart) return;
          setOffset({
            x: dragStart.offsetX + event.clientX - dragStart.x,
            y: dragStart.offsetY + event.clientY - dragStart.y
          });
        }}
        onPointerUp={() => setDragStart(null)}
        onPointerCancel={() => setDragStart(null)}
      >
        <img
          src={src}
          alt={title}
          draggable={false}
          style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }}
        />
      </div>
      <div className="floating-controls" aria-label="Normal image controls">
        <button type="button" onClick={() => setScale((value) => Math.max(0.5, value - 0.15))} title="Zoom out">
          <ZoomOut size={17} />
        </button>
        <span>{Math.round(scale * 100)}%</span>
        <button type="button" onClick={() => setScale((value) => Math.min(3, value + 0.15))} title="Zoom in">
          <ZoomIn size={17} />
        </button>
        <button
          type="button"
          onClick={() => {
            setScale(1);
            setOffset({ x: 0, y: 0 });
          }}
          title="Reset view"
        >
          <RotateCcw size={17} />
        </button>
      </div>
    </div>
  );
}
