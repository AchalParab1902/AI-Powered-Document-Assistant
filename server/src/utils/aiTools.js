import { DOCUMENT_STATUS } from '../models/Document.js';

// The functions the AI model may ask for. This is the full whitelist, and all
// of them only read data. services/toolService.js runs them.
//
// None takes a user id: the server always uses the signed-in user, so the
// model cannot ask for someone else's data.
//
// parameters is JSON Schema. The provider enforces it strictly, which requires
// every property to be listed in `required`; optional ones allow null instead.

const STATUSES = Object.values(DOCUMENT_STATUS);
export const MAX_LISTED_DOCUMENTS = 20;

export const AI_TOOLS = Object.freeze([
  {
    name: 'getUserDocumentCount',
    description:
      'Returns how many documents the user has uploaded: the total and the number in each processing status. Use it for questions about how many documents there are.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  {
    name: 'getUserDocumentList',
    description: `Returns the user's uploaded documents, newest first, with name, status, page count, size and upload date, and the total number that match. At most ${MAX_LISTED_DOCUMENTS} are returned. It does not return what the documents say.`,
    parameters: {
      type: 'object',
      properties: {
        status: {
          type: ['string', 'null'],
          enum: [...STATUSES, null],
          description: 'Only documents with this status, or null for all. Ready: can be asked about. Failed: could not be processed.',
        },
        limit: {
          type: ['integer', 'null'],
          description: `How many to return, from 1 to ${MAX_LISTED_DOCUMENTS}, or null for ${MAX_LISTED_DOCUMENTS}.`,
        },
      },
      required: ['status', 'limit'],
      additionalProperties: false,
    },
  },
]);

// Only offered in a chat about a document (services/agentService.js). It takes
// no document id: the server searches the document of that chat.
export const DOCUMENT_SEARCH_TOOL = Object.freeze({
  name: 'searchDocument',
  description:
    'Searches the text of the document this chat is about and returns the passages that match best, each with an id and page number. Use it for every question that could be about what the document says.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description:
          'What to look for, as a complete question or phrase in the language of the document if known. It must make sense without the rest of the conversation: replace words like "it" or "that" with what they refer to.',
      },
    },
    required: ['query'],
    additionalProperties: false,
  },
});

const MAX_QUERY_LENGTH = 1000;

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// Checks the arguments the model sent (a JSON string) before anything runs:
// they are untrusted input, like a request body. Returns { args } or { error }.
export function parseToolArguments(name, json) {
  const tool = [...AI_TOOLS, DOCUMENT_SEARCH_TOOL].find((t) => t.name === name);
  if (!tool) return { error: 'Unknown function' };

  let args;
  try {
    args = JSON.parse(json || '{}');
  } catch {
    return { error: 'Arguments are not valid JSON' };
  }
  if (!isObject(args)) return { error: 'Arguments must be an object' };

  const unknown = Object.keys(args).filter((key) => !Object.hasOwn(tool.parameters.properties, key));
  if (unknown.length > 0) return { error: `Unknown arguments: ${unknown.join(', ')}` };

  if (name === 'searchDocument') {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    return query ? { args: { query: query.slice(0, MAX_QUERY_LENGTH) } } : { error: 'query must be text' };
  }

  const { status = null, limit = null } = args;
  if (status !== null && !STATUSES.includes(status)) return { error: `status must be one of ${STATUSES.join(', ')} or null` };
  if (limit !== null && (!Number.isInteger(limit) || limit < 1 || limit > MAX_LISTED_DOCUMENTS)) {
    return { error: `limit must be a whole number from 1 to ${MAX_LISTED_DOCUMENTS} or null` };
  }
  return { args: { status, limit } };
}
