import { useEffect, useMemo, useState } from 'react';
import { GenerationPanel } from './components/GenerationPanel';
import { LibraryRail } from './components/LibraryRail';
import { ViewerShell } from './components/ViewerShell';
import { fetchGeneratedImages, fetchGenerationJobs, fetchHealth, startGenerationJob } from './lib/api';
import { sampleImages } from './lib/samples';
import type { GeneratedImageRecord, GenerationJob, HealthResponse, ImageItem, ViewerMode } from './lib/types';

function App() {
  const [images, setImages] = useState<ImageItem[]>(sampleImages);
  const [selectedId, setSelectedId] = useState(sampleImages[0].id);
  const [viewerMode, setViewerMode] = useState<ViewerMode>(sampleImages[0].mode);
  const [uploadMode, setUploadMode] = useState<ViewerMode>('normal');
  const [generateMode, setGenerateMode] = useState<ViewerMode>('panorama');
  const [prompt, setPrompt] = useState('A quiet coastal lighthouse at blue hour with soft mist and warm window light');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedImage = useMemo(() => images.find((image) => image.id === selectedId) || images[0], [images, selectedId]);
  const hasActiveJobs = jobs.some((job) => job.status === 'queued' || job.status === 'running');

  useEffect(() => {
    void Promise.all([fetchHealth(), fetchGeneratedImages(), fetchGenerationJobs()])
      .then(([value, generatedImages, generationJobs]) => {
        setHealth(value);
        setJobs(generationJobs);
        if (generatedImages.length > 0) {
          const restoredImages = generatedRecordsToItems(generatedImages);
          setImages(mergeGeneratedImages(restoredImages, sampleImages));
          setSelectedId(restoredImages[0].id);
        }
      })
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    if (!hasActiveJobs) {
      return;
    }

    const refresh = async () => {
      try {
        const [generatedImages, generationJobs] = await Promise.all([fetchGeneratedImages(), fetchGenerationJobs()]);
        setJobs(generationJobs);
        setImages((current) => mergeGeneratedImages(generatedRecordsToItems(generatedImages), current));
      } catch (refreshError) {
        setError(refreshError instanceof Error ? refreshError.message : 'Could not refresh generation jobs.');
      }
    };

    const interval = window.setInterval(() => {
      void refresh();
    }, 1600);
    void refresh();
    return () => window.clearInterval(interval);
  }, [hasActiveJobs]);

  useEffect(() => {
    if (selectedImage) {
      setViewerMode(selectedImage.mode);
    }
  }, [selectedImage?.id]);

  const handleUpload = (files: FileList | null, mode: ViewerMode) => {
    if (!files?.length) return;
    const nextImages = Array.from(files).map((file) => {
      const title = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      return {
        id: `upload-${crypto.randomUUID()}`,
        title,
        url: URL.createObjectURL(file),
        mode,
        source: 'upload' as const
      };
    });
    setImages((current) => [...nextImages, ...current]);
    setSelectedId(nextImages[0].id);
    setViewerMode(mode);
  };

  const handleGenerate = async () => {
    setBusy(true);
    setError(null);
    try {
      const job = await startGenerationJob({ prompt, mode: generateMode });
      setJobs((current) => [job, ...current.filter((existing) => existing.id !== job.id)]);
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : 'Could not start generation.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectJobImage = (job: GenerationJob) => {
    if (!job.image) {
      return;
    }
    setSelectedId(job.image.id);
    setViewerMode(job.image.mode);
  };

  return (
    <div className="app-shell">
      <LibraryRail
        images={images}
        jobs={jobs}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onSelectJobImage={handleSelectJobImage}
        onUpload={handleUpload}
        uploadMode={uploadMode}
        onUploadModeChange={setUploadMode}
      />
      <ViewerShell image={selectedImage} mode={viewerMode} onModeChange={setViewerMode} />
      <GenerationPanel
        prompt={prompt}
        mode={generateMode}
        health={health}
        busy={busy}
        error={error}
        onPromptChange={setPrompt}
        onModeChange={setGenerateMode}
        onGenerate={handleGenerate}
      />
    </div>
  );
}

function generatedRecordsToItems(records: GeneratedImageRecord[]): ImageItem[] {
  return records.map((image) => ({
    id: image.id,
    title: image.title,
    url: image.url,
    mode: image.mode,
    source: 'generated',
    prompt: image.prompt,
    provider: image.provider
  }));
}

function mergeGeneratedImages(generatedImages: ImageItem[], currentImages: ImageItem[]): ImageItem[] {
  const generatedIds = new Set(generatedImages.map((image) => image.id));
  const localImages = currentImages.filter((image) => image.source !== 'generated' && !generatedIds.has(image.id));
  return [...generatedImages, ...localImages];
}

export default App;
