import { ChevronDown, CircleCheck, CircleX, FileSearch, MessageCircleQuestion, RefreshCw, Sparkles, UploadCloud } from 'lucide-react';
import api from '../api/client';
import { MAX_UPLOAD_MB } from '../api/documents';
import { Card } from '../components/dashboard/widgets';
import Button from '../components/ui/Button';
import PageHeader from '../components/ui/PageHeader';
import { useWorkspace } from '../context/WorkspaceContext';
import useLoad from '../hooks/useLoad';

const QUESTIONS = [
  {
    q: 'Which files can I upload?',
    a: `PDF files up to ${MAX_UPLOAD_MB} MB whose text can be selected. Scanned pages are only pictures of text, so they cannot be read yet.`,
  },
  {
    q: 'Why did processing fail?',
    a: 'The reason is shown under the name of the document and in your notifications. The usual ones are a scanned PDF, a password, or a damaged file. If the AI service was busy, delete the document and upload it again later.',
  },
  {
    q: 'Where do the answers come from?',
    a: 'From passages of your document that match the question. Each answer shows the pages it is based on; select a page to see the passage and open it in the PDF. AI can make mistakes, so check important answers.',
  },
  {
    q: 'Can I ask about several documents at once?',
    a: '“Compare documents” on the dashboard works with two documents, and you can keep asking about both in that conversation. Every other conversation is about one document.',
  },
  {
    q: 'What happens when I delete a document?',
    a: 'The file, its text and its search data are removed for good, and its storage is free again. Conversations about it stay in your history, including the passages they quote, until you delete them.',
  },
  {
    q: 'Who can see my documents?',
    a: 'Only your account. The text of your documents and your questions are sent to the AI provider set up for this app, so do not upload anything that must not leave your organisation.',
  },
  {
    q: 'I am not getting the code to change my password',
    a: 'Look in the spam folder, and wait a minute before asking for another code. Codes are valid for 10 minutes.',
  },
];

const STEPS = [
  { icon: UploadCloud, title: 'Upload a PDF', text: 'It is ready as soon as its status is Completed.' },
  { icon: MessageCircleQuestion, title: 'Ask questions', text: 'In plain language. Follow-up questions work too.' },
  { icon: FileSearch, title: 'Check the sources', text: 'Open the page an answer is based on.' },
];

async function loadStatus() {
  const [health, ai] = await Promise.allSettled([api.get('/health'), api.get('/ai/status')]);
  return [
    { label: 'App and database', ok: health.status === 'fulfilled', bad: 'Not reachable' },
    { label: 'AI answers', ok: ai.status === 'fulfilled' && ai.value.data.data.configured, bad: ai.status === 'fulfilled' ? 'Not set up on the server' : 'Not reachable' },
  ];
}

export default function HelpPage() {
  const { openUpload, openAiAction } = useWorkspace();
  const { data: services, loading, reload } = useLoad(loadStatus);

  return (
    <div className="space-y-6">
      <PageHeader title="Help & support" text="How DocuMind works, and what to do when something does not.">
        <Button variant="secondary" icon={UploadCloud} onClick={openUpload}>
          Upload PDF
        </Button>
        <Button variant="secondary" icon={Sparkles} onClick={() => openAiAction('ask')}>
          Ask AI
        </Button>
      </PageHeader>

      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {STEPS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="card p-5">
            <Icon className="w-5 h-5 text-brand-600" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-ink-900">{title}</p>
            <p className="mt-1 text-[13px] text-ink-500">{text}</p>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <Card title="Common questions" className="lg:col-span-2" bodyClass="pb-2">
          <div className="divide-y divide-ink-100 border-t border-ink-100">
            {QUESTIONS.map(({ q, a }) => (
              <details key={q} className="group">
                <summary className="px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer list-none text-sm font-medium text-ink-900 hover:bg-ink-50/70 [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="w-4 h-4 text-ink-400 flex-shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="px-5 pb-4 pr-12 text-sm text-ink-600 leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </Card>

        <div className="space-y-6">
          <Card
            title="Service status"
            action={<Button variant="ghost" size="icon" icon={RefreshCw} className={`!w-8 !h-8 ${loading ? '[&>svg]:animate-spin' : ''}`} onClick={() => reload()} disabled={loading} aria-label="Check again" title="Check again" />}
          >
            <ul className="space-y-3 text-sm">
              {(services ?? [{ label: 'App and database' }, { label: 'AI answers' }]).map(({ label, ok, bad }) => (
                <li key={label} className="flex items-center justify-between gap-3">
                  <span className="text-ink-600">{label}</span>
                  {ok === undefined ? (
                    <span className="skeleton h-4 w-16" />
                  ) : (
                    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${ok ? 'text-emerald-700' : 'text-red-700'}`}>
                      {ok ? <CircleCheck className="w-4 h-4" aria-hidden="true" /> : <CircleX className="w-4 h-4" aria-hidden="true" />}
                      {ok ? 'Working' : bad}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-4 pt-4 border-t border-ink-100 text-xs text-ink-500 leading-relaxed">If a problem continues, contact the person who runs this app and include the message you see.</p>
          </Card>

          <Card title="Keyboard shortcuts">
            <dl className="space-y-3 text-sm">
              {[
                ['Search', 'Ctrl K'],
                ['Send a message', 'Enter'],
                ['New line in a message', 'Shift Enter'],
                ['Close a dialog or menu', 'Esc'],
              ].map(([name, keys]) => (
                <div key={name} className="flex items-center justify-between gap-3">
                  <dt className="text-ink-600">{name}</dt>
                  <dd className="px-1.5 py-0.5 rounded-md border border-ink-200 text-[11px] font-medium text-ink-600 whitespace-nowrap">{keys}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
