import { Loader2, Sparkles } from 'lucide-react';
import type { HealthResponse, ViewerMode } from '../lib/types';

type GenerationPanelProps = {
  prompt: string;
  mode: ViewerMode;
  health: HealthResponse | null;
  busy: boolean;
  error: string | null;
  onPromptChange: (prompt: string) => void;
  onModeChange: (mode: ViewerMode) => void;
  onGenerate: () => void;
};

export function GenerationPanel({
  prompt,
  mode,
  health,
  busy,
  error,
  onPromptChange,
  onModeChange,
  onGenerate
}: GenerationPanelProps) {
  const codexAvailable = Boolean(health?.codexAvailable && health?.codexEnabled);

  return (
    <aside className="generation-panel">
      <div className="panel-heading">
        <Sparkles size={19} />
        <div>
          <strong>Generate</strong>
          <span>{codexAvailable ? health?.defaultImageModel : 'Codex login needed'}</span>
        </div>
      </div>

      <label className="field-label" htmlFor="prompt">
        Prompt
      </label>
      <textarea
        id="prompt"
        value={prompt}
        onChange={(event) => onPromptChange(event.target.value)}
        placeholder="A glass observatory above a quiet fjord at midnight..."
      />

      <label className="field-label">Viewer mode</label>
      <div className="segmented">
        <button type="button" className={mode === 'normal' ? 'active' : ''} onClick={() => onModeChange('normal')}>
          Normal
        </button>
        <button
          type="button"
          className={mode === 'panorama' ? 'active' : ''}
          onClick={() => onModeChange('panorama')}
        >
          Panorama
        </button>
      </div>

      <label className="field-label">Model</label>
      <div className="route-list">
        <button
          type="button"
          className="active"
          disabled={!codexAvailable}
          title={
            codexAvailable
              ? 'Generate through Codex App Server'
              : 'Run codex login or make sure ~/.codex/auth.json exists, then restart the server'
          }
        >
          <strong>Codex app-server</strong>
          <span>{codexAvailable ? 'Image generation route' : 'Needs Codex auth'}</span>
        </button>
      </div>

      {error && <div className="inline-error">{error}</div>}

      <button className="primary-action" type="button" onClick={onGenerate} disabled={busy || !prompt.trim() || !codexAvailable}>
        {busy ? <Loader2 className="spin" size={18} /> : <Sparkles size={18} />}
        <span>{busy ? 'Starting job' : 'Start generation'}</span>
      </button>
    </aside>
  );
}
