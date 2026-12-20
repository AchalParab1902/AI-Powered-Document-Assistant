import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseLimit, parsePagination } from '../utils/pagination.js';
import { validateAiAction, validateNewSession, validateSearch, validateSessionMessage, validateSessionTitle } from '../utils/validators.js';
import { AI_ACTIONS, runAiAction } from '../services/aiActionService.js';
import { MAX_MESSAGE_LENGTH } from '../services/chatService.js';
import * as sessionService from '../services/sessionService.js';

function rejectIfInvalid(errors) {
  if (Object.keys(errors).length > 0) throw ApiError.badRequest(Object.values(errors)[0], errors);
}

// POST /api/chat/sessions  { documentId, title? }
export async function createSession(req, res) {
  rejectIfInvalid(validateNewSession(req.body));
  const { documentId, title } = req.body;
  const session = await sessionService.createSession({ userId: req.user._id, documentId, title });
  sendSuccess(res, { statusCode: 201, message: 'Conversation created', data: { session } });
}

// GET /api/chat/sessions?page=1&limit=20&documentId=...&search=...  (most recently active first)
export async function listSessions(req, res) {
  const { documentId, search } = req.query;
  rejectIfInvalid(validateSearch(req.query));
  if (documentId !== undefined && (typeof documentId !== 'string' || !mongoose.isValidObjectId(documentId))) {
    throw ApiError.badRequest('documentId is not valid');
  }
  const data = await sessionService.listSessions({ userId: req.user._id, documentId, search: search?.trim(), ...parsePagination(req.query) });
  sendSuccess(res, { message: 'Conversations retrieved', data });
}

// GET /api/chat/sessions/:sessionId
export async function getSession(req, res) {
  const session = await sessionService.getSession({ sessionId: req.params.sessionId, userId: req.user._id });
  sendSuccess(res, { message: 'Conversation retrieved', data: { session } });
}

// GET /api/chat/sessions/:sessionId/messages?limit=50&before=<message id>
export async function getMessages(req, res) {
  const data = await sessionService.getMessages({
    sessionId: req.params.sessionId,
    userId: req.user._id,
    limit: parseLimit(req.query.limit, { fallback: 50, max: 100 }),
    before: req.query.before,
  });
  sendSuccess(res, { message: 'Messages retrieved', data });
}

// POST /api/chat/sessions/:sessionId/messages  { content }
export async function sendMessage(req, res) {
  rejectIfInvalid(validateSessionMessage(req.body, { maxLength: MAX_MESSAGE_LENGTH }));
  const data = await sessionService.sendSessionMessage({
    sessionId: req.params.sessionId,
    userId: req.user._id,
    content: req.body.content.trim(),
  });
  sendSuccess(res, { message: 'Answer generated', data });
}

// POST /api/chat/actions  { action, documentIds }
// Summary, study notes, quiz, key points or comparison, saved as a new conversation.
export async function runAction(req, res) {
  rejectIfInvalid(validateAiAction(req.body, { actions: AI_ACTIONS }));
  const { action, documentIds } = req.body;
  const session = await runAiAction({ action, documentIds, userId: req.user._id });
  sendSuccess(res, { statusCode: 201, message: 'Result saved as a conversation', data: { session } });
}

// PATCH /api/chat/sessions/:sessionId  { title }
export async function renameSession(req, res) {
  rejectIfInvalid(validateSessionTitle(req.body));
  const session = await sessionService.renameSession({ sessionId: req.params.sessionId, userId: req.user._id, title: req.body.title.trim() });
  sendSuccess(res, { message: 'Conversation renamed', data: { session } });
}

// DELETE /api/chat/sessions/:sessionId
export async function deleteSession(req, res) {
  await sessionService.deleteSession({ sessionId: req.params.sessionId, userId: req.user._id });
  sendSuccess(res, { message: 'Conversation deleted' });
}
