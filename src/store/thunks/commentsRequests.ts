import { createAsyncThunk } from '@reduxjs/toolkit';
import { jsonHeaders } from '../../library/ThunksUtils';
import { timeout } from '../../utils';
import { commentsPath, type CommentsTreePath, type CommentsTreePayload } from '../../library/comments-api-trees';
import { commentsbodyPath, type CommentsBodyPath, type CommentbodyArgs } from '../../library/comments-api-body';
import type { CommentItem } from '../../types/comments';
import type { CommentsFor } from '../slices/commentsSlice';

async function postForComments(url: string, body: unknown, signal?: AbortSignal): Promise<CommentItem[]> {
  const controller = new AbortController();
  signal?.addEventListener('abort', () => controller.abort());
  const timeoutId = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || `Request failed (${response.status})`);
    }
    const data: unknown = await response.json();
    const comments = Array.isArray(data) ? data : (data as { comments?: unknown } | null)?.comments;
    // Validation errors come back as [{ param, message }].
    if (!Array.isArray(comments) || (comments[0] && 'param' in comments[0] && 'message' in comments[0]))
      throw new Error('Invalid comments response format');
    return comments as CommentItem[];
  } finally {
    clearTimeout(timeoutId);
  }
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Comments fetch failed');

export interface FetchCommentsTreeArg {
  _for: CommentsFor;
  commentsId: number;
  /** Reply trees: the parent comment's user id (root comments have none). */
  userId?: number;
  path: CommentsTreePath;
  payload: CommentsTreePayload;
  /** This read in the section's readKeys once it succeeds (commentsReadKey); not sent. */
  readKey?: string;
}

/** One comments tree (root or replies), as skeletons: no body, author name or date yet. */
export const fetchCommentsTree = createAsyncThunk<CommentItem[], FetchCommentsTreeArg, { rejectValue: string }>(
  'comments/fetchCommentsTree',
  async ({ path, payload }, { rejectWithValue }) => {
    try {
      return await postForComments(commentsPath(path), payload);
    } catch (error) {
      return rejectWithValue(messageOf(error));
    }
  },
);

/**
 * Who started a body fetch, for the heading's loaders: `auto` (bodies after a tree loads) and `rescan`
 * spin the rescan bubble; `selected` (the selected comments' refresh bubble) spins that one.
 */
export type CommentsBodyFetchSource = 'auto' | 'rescan' | 'selected';

export interface FetchCommentsBodyArg {
  _for: CommentsFor;
  commentsId: number;
  path: CommentsBodyPath;
  payload: CommentbodyArgs;
}

export const fetchCommentsBody = createAsyncThunk<CommentItem[], FetchCommentsBodyArg, { rejectValue: string }>(
  'comments/fetchCommentsBody',
  // Aborted when the section is cleared (comments.ts).
  async ({ path, payload }, { rejectWithValue, signal }) => {
    try {
      return await postForComments(commentsbodyPath(path), payload, signal);
    } catch (error) {
      return rejectWithValue(messageOf(error));
    }
  },
);
