import { GitCompareArrows, GraduationCap, ListChecks, MessageCircleQuestion, NotebookPen, ScrollText } from 'lucide-react';

// The one-click AI tasks. All but "ask" are done by POST /api/chat/actions
// (services/aiActionService.js on the server); "ask" opens an empty chat.
export const AI_ACTIONS = {
  summary: { label: 'Summarize a PDF', text: 'The main points in a short overview', icon: ScrollText, documents: 1, run: 'Summarize' },
  ask: { label: 'Ask questions', text: 'Chat with a document, with page sources', icon: MessageCircleQuestion, documents: 1, run: 'Start chat' },
  notes: { label: 'Generate study notes', text: 'Facts and terms grouped by topic', icon: NotebookPen, documents: 1, run: 'Generate notes' },
  quiz: { label: 'Generate a quiz', text: 'Multiple-choice questions with answers', icon: GraduationCap, documents: 1, run: 'Generate quiz' },
  key_points: { label: 'Extract key points', text: 'The most important facts, dates and duties', icon: ListChecks, documents: 1, run: 'Extract key points' },
  compare: { label: 'Compare documents', text: 'What two PDFs share and where they differ', icon: GitCompareArrows, documents: 2, run: 'Compare' },
};
