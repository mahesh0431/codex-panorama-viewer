import { CheckCircle2, Circle, Image, Loader2, Upload, XCircle } from 'lucide-react';
import type { GenerationJob, ImageItem, ViewerMode } from '../lib/types';

type LibraryRailProps = {
  images: ImageItem[];
  jobs: GenerationJob[];
  selectedId: string;
  onSelect: (id: string) => void;
  onSelectJobImage: (job: GenerationJob) => void;
  onUpload: (files: FileList | null, mode: ViewerMode) => void;
  uploadMode: ViewerMode;
  onUploadModeChange: (mode: ViewerMode) => void;
};

export function LibraryRail({
  images,
  jobs,
  selectedId,
  onSelect,
  onSelectJobImage,
  onUpload,
  uploadMode,
  onUploadModeChange
}: LibraryRailProps) {
  const activeJobs = jobs.filter((job) => job.status === 'queued' || job.status === 'running');
  const failedJobs = jobs.filter((job) => job.status === 'failed').slice(0, 3);
  const visibleJobs = [...activeJobs, ...failedJobs];

  return (
    <aside className="library-rail">
      <div className="brand">
        <div className="brand-mark">
          <Image size={20} />
        </div>
        <div>
          <strong>Panorama Studio</strong>
          <span>Local viewer</span>
        </div>
      </div>

      <div className="upload-box">
        <div className="segmented compact">
          <button
            type="button"
            className={uploadMode === 'normal' ? 'active' : ''}
            onClick={() => onUploadModeChange('normal')}
          >
            Normal
          </button>
          <button
            type="button"
            className={uploadMode === 'panorama' ? 'active' : ''}
            onClick={() => onUploadModeChange('panorama')}
          >
            Panorama
          </button>
        </div>
        <label className="upload-target">
          <Upload size={18} />
          <span>Import image</span>
          <input type="file" accept="image/*" multiple onChange={(event) => onUpload(event.target.files, uploadMode)} />
        </label>
      </div>

      {visibleJobs.length > 0 && (
        <div className="job-section">
          <div className="rail-section-title">
            <span>Generation threads</span>
            <small>{activeJobs.length} active</small>
          </div>
          <div className="job-list">
            {visibleJobs.map((job) => (
              <button
                type="button"
                key={job.id}
                className={`job-item ${job.status} ${job.status === 'failed' ? 'compact-job' : ''}`}
                onClick={() => onSelectJobImage(job)}
                disabled={!job.image}
              >
                <span className="job-icon">{renderJobIcon(job)}</span>
                <span className="job-copy">
                  <strong>{titleFromPrompt(job.prompt)}</strong>
                  <small>
                    {job.threadId ? `Thread ${job.threadId.slice(0, 8)}` : 'Starting thread'} · {job.mode}
                  </small>
                  <em>{job.error || job.progress}</em>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="library-list">
        {images.map((image) => (
          <button
            type="button"
            key={image.id}
            className={`library-item ${image.id === selectedId ? 'active' : ''}`}
            onClick={() => onSelect(image.id)}
          >
            <img src={image.url} alt="" />
            <span>
              <strong>{image.title}</strong>
              <small>{image.mode === 'panorama' ? 'Panoramic' : 'Normal'} · {image.source}</small>
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}

function renderJobIcon(job: GenerationJob) {
  if (job.status === 'completed') {
    return <CheckCircle2 size={16} />;
  }
  if (job.status === 'failed') {
    return <XCircle size={16} />;
  }
  if (job.status === 'running') {
    return <Loader2 className="spin" size={16} />;
  }
  return <Circle size={16} />;
}

function titleFromPrompt(prompt: string): string {
  const words = prompt.trim().split(/\s+/).slice(0, 4).join(' ');
  return words || 'Image generation';
}
