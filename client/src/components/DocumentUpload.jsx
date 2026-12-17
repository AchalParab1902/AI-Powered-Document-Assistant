import { useRef, useState } from 'react';
import { Loader2, UploadCloud } from 'lucide-react';
import { getApiError } from '../api/client';
import { MAX_UPLOAD_MB, uploadDocument, validatePdfFile } from '../api/documents';
import FormAlert from './FormAlert';

// Drag-and-drop (or click-to-browse) area that uploads one PDF at a time.
// Calls onUploaded(document) when the server has accepted the file.
export default function DocumentUpload({ onUploaded }) {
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
    try {
      const document = await uploadDocument(file, { onProgress: setProgress });
      onUploaded?.(document);
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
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
    <div className="space-y-3">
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
        className={`w-full border-2 border-dashed rounded-2xl p-8 bg-white text-center transition group shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          isDragging ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-300 hover:border-indigo-500'
        } ${isUploading ? 'cursor-wait' : 'cursor-pointer'}`}
      >
        <div className="pointer-events-none">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
            {isUploading ? <Loader2 className="w-7 h-7 animate-spin" /> : <UploadCloud className="w-7 h-7" />}
          </div>

          {isUploading ? (
            <>
              <h3 className="text-base font-semibold text-slate-800 truncate">Uploading {uploadingName}</h3>
              <div
                className="mt-4 h-2 max-w-sm mx-auto rounded-full bg-slate-100 overflow-hidden"
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="h-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-xs text-slate-500 mt-2">{progress}%</p>
            </>
          ) : (
            <>
              <h3 className="text-base font-semibold text-slate-800">
                {isDragging ? 'Drop your PDF here' : 'Upload a PDF Document'}
              </h3>
              <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
                Drag and drop your file here, or click to browse. Max file size: {MAX_UPLOAD_MB} MB.
              </p>
              <span className="inline-block mt-4 px-4 py-2 bg-slate-100 group-hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition">
                Select PDF File
              </span>
            </>
          )}
        </div>
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={handleInputChange}
      />

      <FormAlert message={error} />
    </div>
  );
}
