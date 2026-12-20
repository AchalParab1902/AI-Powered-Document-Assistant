import { ChatMessage, ChatSession, Document } from '../models/index.js';
import { getDocumentTotals } from './documentService.js';
import { largestDocuments, storageInfo } from './storageService.js';

// Numbers for the dashboard and the analytics page. All of them are counted
// from the user's own records when asked for; nothing is estimated. Deleted
// documents and conversations are therefore no longer part of them.

const DAY = 24 * 60 * 60 * 1000;
export const PERIODS = Object.freeze([7, 30, 90]);

// Returns the name of a valid time zone, or null.
export function parseTimeZone(value) {
  if (typeof value !== 'string' || value.length > 64) return null;
  try {
    return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

// "2026-12-20": the calendar day it is in this time zone.
const dayIn = (date, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

// The last `count` calendar days in this time zone, oldest first.
export function lastDays(count, timeZone, now = new Date()) {
  const today = Date.parse(`${dayIn(now, timeZone)}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(today - (count - 1 - i) * DAY).toISOString().slice(0, 10));
}

// How many records were created on each day, as a Map of day to count.
async function countPerDay(model, filter, since, timeZone) {
  const groups = await model.aggregate([
    { $match: { ...filter, createdAt: { $gte: since } } },
    { $group: { _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: timeZone } }, count: { $sum: 1 } } },
  ]);
  return new Map(groups.map((g) => [g._id, g.count]));
}

const sumOf = (days, counts) => days.reduce((sum, day) => sum + (counts.get(day) ?? 0), 0);

// null when the earlier period is empty: there is nothing to compare with.
const changePercent = (current, previous) => (previous === 0 ? null : Math.round(((current - previous) / previous) * 100));

async function recentActivity(user, limit) {
  const [documents, questions] = await Promise.all([
    Document.find({ userId: user._id }).sort({ createdAt: -1 }).limit(limit),
    ChatMessage.find({ userId: user._id, role: 'user' }).sort({ createdAt: -1 }).limit(limit),
  ]);
  const sessions = await ChatSession.find({ userId: user._id, _id: { $in: questions.map((q) => q.sessionId) } });
  const titles = new Map(sessions.map((s) => [String(s._id), s.title]));
  return [
    ...documents.map((d) => ({ type: 'upload', text: d.originalName, documentId: String(d._id), at: d.createdAt })),
    ...questions.map((q) => ({
      type: 'question',
      text: q.content.length > 140 ? `${q.content.slice(0, 139).toWellFormed()}…` : q.content,
      sessionId: String(q.sessionId),
      sessionTitle: titles.get(String(q.sessionId)) ?? '',
      at: q.createdAt,
    })),
    { type: 'signup', text: '', at: user.createdAt },
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
}

// days: length of the charts, one of PERIODS.
export async function getDashboard({ user, days, timeZone }) {
  const userId = user._id;
  // Two periods (to compare them) and always this and last month.
  const span = lastDays(Math.max(days * 2, 62), timeZone);
  const since = new Date(Date.now() - (span.length + 1) * DAY); // a little early; days are matched exactly below
  const asked = { userId, role: 'user' };

  const [totals, uploads, questions, questionTotal, sessionTotal, activeSessions, largest, activity] = await Promise.all([
    getDocumentTotals(userId),
    countPerDay(Document, { userId }, since, timeZone),
    countPerDay(ChatMessage, asked, since, timeZone),
    ChatMessage.countDocuments(asked),
    ChatSession.countDocuments({ userId }),
    ChatSession.countDocuments({ userId, updatedAt: { $gte: new Date(Date.now() - 7 * DAY) } }),
    largestDocuments(userId),
    recentActivity(user, 8),
  ]);

  const period = span.slice(-days);
  const before = span.slice(-2 * days, -days);
  const compare = (counts) => {
    const current = sumOf(period, counts);
    const previous = sumOf(before, counts);
    return { current, previous, changePercent: changePercent(current, previous) };
  };
  const month = span.at(-1).slice(0, 7);
  const lastMonth = new Date(Date.parse(`${month}-01T00:00:00Z`) - DAY).toISOString().slice(0, 7);
  const inMonth = (name) => sumOf(span.filter((day) => day.startsWith(name)), questions);

  return {
    days,
    timeZone,
    documents: { total: totals.total, byStatus: totals.byStatus, period: compare(uploads) },
    questions: { total: questionTotal, thisMonth: inMonth(month), lastMonth: inMonth(lastMonth), period: compare(questions) },
    storage: { ...storageInfo(totals.totalSize), largest },
    sessions: { total: sessionTotal, activeThisWeek: activeSessions },
    series: period.map((date) => ({ date, uploads: uploads.get(date) ?? 0, questions: questions.get(date) ?? 0 })),
    activity,
  };
}
