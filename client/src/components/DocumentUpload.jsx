import { useRef, useState } from 'react';
import { FileUp, Loader2, ShieldCheck, UploadCloud } from 'lucide-react';
import { getApiError } from '../api/client';
import { MAX_UPLOAD_MB, uploadDocument, validatePdfFile } from '../api/documents';
import FormAlert from './FormAlert';

// Drag-and-drop (or click-to-browse) area that uploads one PDF at a time.
// Calls onUploaded(document) when the server has accepted the file, and
// onBusyChange(true/false) when an upload starts and ends.
export default function DocumentUpload({ onUploaded, onBusyChange, className = '' }) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(null); // null when idle, 0-100 while uploading
  const [uploadingName, setUploadingName] = useState('');
  const [error, setError] = useState('');

  const isUploading = progress !== null;

  async function handleFiles(fileList) {
    if (isUploading) return;
    const files = Array.from(fileList ?? []);
    if (files.length === 0) return;
    if (files.length > 1) {
      setError('Please upload one PDF at a time.');
      return;
    }

    const [file] = files;
    const problem = validatePdfFile(file);
    if (problem) {
      setError(problem);
      return;
    }

    setError('');
    setUploadingName(file.name);
    setProgress(0);
    onBusyChange?.(true);
    try {
      const document = await uploadDocument(file, { onProgress: setProgress });
      onUploaded?.(document);
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      onBusyChange?.(false);
      setProgress(null);
      setUploadingName('');
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    handleFiles(event.dataTransfer.files);
  }

  function handleInputChange(event) {
    handleFiles(event.target.files);
    // Reset so choosing the same file again still triggers a change.
    event.target.value = '';
  }

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        disabled={isUploading}
        className={`group relative flex-1 min-h-[200px] w-full rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 ${
          isDragging
            ? 'border-brand-500 bg-brand-50/70 scale-[0.995]'
            : 'border-ink-200 bg-ink-50/60 hover:border-brand-400 hover:bg-brand-50/30'
        } ${isUploading ? 'cursor-wait' : 'cursor-pointer'}`}
      >
        <div className="pointer-events-none flex flex-col items-center justify-center h-full">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-200 ${
              isDragging || isUploading
                ? 'bg-primary text-white shadow-brand'
                : 'bg-surface text-brand-600 shadow-raised ring-1 ring-ink-200/70 group-hover:-translate-y-0.5 group-hover:shadow-brand group-hover:bg-primary group-hover:text-white'
            }`}
          >
            {isUploading ? <Loader2 className="w-6 h-6 animate-spin" /> : isDragging ? <FileUp className="w-6 h-6" /> : <UploadCloud className="w-6 h-6" />}
          </div>

          {isUploading ? (
            <div className="mt-5 w-full max-w-sm">
              <p className="text-sm font-semibold text-ink-900 truncate">Uploading {uploadingName}</p>
              <div
                className="mt-3 h-1.5 rounded-full bg-ink-200/70 overflow-hidden"
                role="progressbar"
                aria-label="Upload progress"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-2 text-xs text-ink-500 tabular-nums">{progress}% uploaded</p>
            </div>
          ) : (
            <>
              <p className="mt-5 text-[15px] font-semibold text-ink-900">
                {isDragging ? 'Drop to upload' : (
                  <>
                    <span className="text-brand-600">Click to upload</span> or drag and drop
                  </>
                )}
              </p>
              <p className="mt-1.5 text-sm text-ink-500">PDF documents with selectable text, up to {MAX_UPLOAD_MB} MB</p>
            </>
          )}
        </div>
      </button>

      <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={handleInputChange} />

      {error ? (
        <FormAlert message={error} onDismiss={() => setError('')} />
      ) : (
        <p className="flex items-center justify-center gap-1.5 py-1.5 px-2 text-center text-xs text-ink-400">
          <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
          Only you can see your files. Their text is sent to the configured AI provider for processing.
        </p>
      )}
    </div>
  );
}
