import mongoose from 'mongoose';
import { ChatMessage, ChatSession, Document, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { askAgent } from './agentService.js';
import { MAX_HISTORY_MESSAGES } from './chatService.js';
import { containsText, findOwnedDocument, touchDocuments } from './documentService.js';

// Saved conversations. Every query includes the owner's userId.

const DEFAULT_TITLE = 'New Conversation'; // same as the default in models/ChatSession.js
const AUTO_TITLE_LENGTH = 60;
const MAX_TITLE_LENGTH = 120; // as in models/ChatSession.js
const PREVIEW_LENGTH = 160;

// The first question becomes the title, shortened at a word where possible.
export function titleFromQuestion(question) {
  const text = question.replace(/\s+/g, ' ').trim();
  if (text.length <= AUTO_TITLE_LENGTH) return text;
  const cut = text.slice(0, AUTO_TITLE_LENGTH - 1).toWellFormed();
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > AUTO_TITLE_LENGTH / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

// Adds each session's documents. "document" is the first one, or null if it has been deleted.
async function withDocuments(sessions, userId) {
  const ids = sessions.flatMap((s) => s.relatedDocumentIds);
  const documents = await Document.find({ _id: { $in: ids }, userId });
  const byId = new Map(documents.map((d) => [String(d._id), d.toJSON()]));
  return sessions.map((s) => {
    const own = s.relatedDocumentIds.map((id) => byId.get(String(id))).filter(Boolean);
    return { ...s.toJSON(), document: own[0] ?? null, documents: own };
  });
}

// The start of each session's newest message, as a Map of session id to
// { role, text }. Sessions without messages are missing.
async function lastMessages(sessions, userId) {
  const found = await ChatMessage.aggregate([
    { $match: { sessionId: { $in: sessions.map((s) => s._id) }, userId } },
    { $sort: { sessionId: 1, createdAt: -1 } },
    { $group: { _id: '$sessionId', role: { $first: '$role' }, content: { $first: '$content' } } },
  ]);
  return new Map(
    found.map(({ _id, role, content }) => {
      const text = content.replace(/\s+/g, ' ').trim();
      return [String(_id), { role, text: text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1).toWellFormed()}…` : text }];
    }),
  );
}

// Someone else's session gets the same 404 as a missing one, so ids cannot be probed.
async function findOwnedSession(sessionId, userId) {
  const session = mongoose.isValidObjectId(sessionId) ? await ChatSession.findOne({ _id: sessionId, userId }) : null;
  if (!session) throw ApiError.notFound('Conversation not found');
  return session;
}

export async function createSession({ userId, documentId, title }) {
  const document = await findOwnedDocument(documentId, userId);
  const session = await ChatSession.create({ userId, relatedDocumentIds: [document._id], title: title?.trim() || undefined });
  return { ...session.toJSON(), document: document.toJSON(), documents: [document.toJSON()] };
}

// Most recently active first. documentId: only conversations about that
// document. search: only titles that contain this text.
export async function listSessions({ userId, documentId, search, page, limit }) {
  const filter = { userId, ...(documentId && { relatedDocumentIds: documentId }), ...(search && { title: containsText(search) }) };
  const [sessions, total] = await Promise.all([
    ChatSession.find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    ChatSession.countDocuments(filter),
  ]);
  const [items, previews] = await Promise.all([withDocuments(sessions, userId), lastMessages(sessions, userId)]);
  return {
    sessions: items.map((s) => ({ ...s, lastMessage: previews.get(s.id) ?? null })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getSession({ sessionId, userId }) {
  const [session] = await withDocuments([await findOwnedSession(sessionId, userId)], userId);
  return session;
}

// The newest messages, oldest first. before: a message id; returns the ones ahead of it.
export async function getMessages({ sessionId, userId, limit, before }) {
  const session = await findOwnedSession(sessionId, userId);
  const filter = { sessionId: session._id, userId };
  if (before !== undefined) {
    const cursor = mongoose.isValidObjectId(before) ? await ChatMessage.findOne({ ...filter, _id: before }) : null;
    if (!cursor) throw ApiError.badRequest('"before" must be the id of a message in this conversation');
    filter.createdAt = { $lt: cursor.createdAt };
  }
  // One extra tells whether there are more.
  const newest = await ChatMessage.find(filter).sort({ createdAt: -1 }).limit(limit + 1);
  return { messages: newest.slice(0, limit).reverse().map((m) => m.toJSON()), hasMore: newest.length > limit };
}

function saveExchange(tx, { sessionId, userId, question, answer }) {
  const now = Date.now();
  const common = { sessionId, userId };
  return ChatMessage.create(
    [
      { ...common, role: 'user', content: question, createdAt: new Date(now) },
      {
        ...common,
        role: 'assistant',
        content: answer.text,
        sourceReferences: answer.sourceReferences,
        toolsUsed: answer.toolsUsed,
        truncated: answer.finishReason === 'length',
        // 1 ms later, so sorting by time always keeps the pair in order.
        createdAt: new Date(now + 1),
      },
    ],
    { session: tx, ordered: true },
  );
}

// A conversation that starts with an answer that already exists.
export async function saveNewConversation({ userId, documents, title, question, answer }) {
  const session = new ChatSession({
    userId,
    relatedDocumentIds: documents.map((d) => d._id),
    title: title.length > MAX_TITLE_LENGTH ? `${title.slice(0, MAX_TITLE_LENGTH - 1).toWellFormed()}…` : title,
  });
  await mongoose.connection.transaction(async (tx) => {
    session.isNew = true; // the transaction may run again after a conflict
    // The account was deleted while the answer was being written.
    if (!(await User.exists({ _id: userId }).session(tx))) throw ApiError.unauthorized();
    await session.save({ session: tx });
    await saveExchange(tx, { sessionId: session._id, userId, question, answer });
  });
  return session.toJSON();
}

export async function renameSession({ sessionId, userId, title }) {
  const session = await findOwnedSession(sessionId, userId);
  // Not activity, so keep the order of the list.
  await ChatSession.updateOne({ _id: session._id, userId }, { title }, { timestamps: false });
  return getSession({ sessionId, userId });
}

// Answers a question and saves both messages. They are saved together, after
// the answer exists: a failed question leaves nothing behind and can be retried.
export async function sendSessionMessage({ sessionId, userId, content }) {
  const session = await findOwnedSession(sessionId, userId);
  const found = await Document.find({ _id: { $in: session.relatedDocumentIds }, userId });
  // In the order of the conversation, whatever order the database returned.
  const documents = session.relatedDocumentIds.map((id) => found.find((d) => d._id.equals(id))).filter(Boolean);
  if (documents.length === 0) {
    throw new ApiError(409, 'The document of this conversation was deleted, so no more questions can be asked.', { code: 'DOCUMENT_DELETED' });
  }

  const { messages: history } = await getMessages({ sessionId, userId, limit: MAX_HISTORY_MESSAGES });
  const answer = await askAgent({ documents, userId, message: content, history });

  const title = session.title === DEFAULT_TITLE ? titleFromQuestion(content) : session.title;
  const saved = await mongoose.connection.transaction(async (tx) => {
    // Also sets updatedAt, which moves the conversation to the top of the list.
    const updated = await ChatSession.findOneAndUpdate({ _id: session._id, userId }, { title }, { returnDocument: 'after', session: tx });
    // Deleted while the answer was being written.
    if (!updated) throw ApiError.notFound('Conversation not found');

    return { updated, messages: await saveExchange(tx, { sessionId: session._id, userId, question: content, answer }) };
  });
  await touchDocuments(documents, userId);

  return {
    session: saved.updated.toJSON(),
    userMessage: saved.messages[0].toJSON(),
    assistantMessage: saved.messages[1].toJSON(),
  };
}

export async function deleteSession({ sessionId, userId }) {
  const session = await findOwnedSession(sessionId, userId);
  // In a transaction, so an answer saved at the same moment cannot leave messages behind.
  await mongoose.connection.transaction(async (tx) => {
    await ChatSession.deleteOne({ _id: session._id, userId }, { session: tx });
    await ChatMessage.deleteMany({ sessionId: session._id, userId }, { session: tx });
  });
}
