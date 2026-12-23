import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '../types';
import { CommentItem, parseCommentId } from '../../types/comments';
import { fetchCommentsBody, fetchCommentsTree, type CommentsBodyFetchSource } from '../thunks/commentsRequests';
import { signedOut } from './sessionSlice';
import { placeByTitle } from '../../library/commentParentType';
import { nextCommentsReadMode, readParentOf, type CommentsReadMode } from '../../library/commentsReadMode';
import { clearData } from './rowSlice';

export type CommentsFor = 'course' | 'quiz' | 'tutorial';

export interface CommentsEntry {
  isOpen: boolean | undefined;
  showSubmitHeading: boolean;
  comments: CommentItem[];
  parentIDs: number[];
  /**
   * This section's own read mode (tree and body fetches). Unset: the default (see
   * effectiveCommentsReadMode).
   */
  readMode?: CommentsReadMode;
  /** The last tree read completed under each parent (commentsReadKey): repeating it only asks for newer comments. Also remembers whose replies were fetched (getIdsPastTreeLimit). */
  readKeys?: string[];
  /**
   * Queues of body fetches in flight in this section, by heading loader: `auto` (auto + rescan
   * sources, the rescan bubble) and `selected` (the selected comments' refresh bubble).
   */
  bodyFetching?: { auto: number; selected: number };
}

type CommentsByKey = Record<number, CommentsEntry>;

export interface CommentsState {
  course: CommentsByKey;
  tutorial: CommentsByKey;
  quiz: CommentsByKey;
}

/** One content's comments section. */
export interface CommentsSection {
  _for: CommentsFor;
  commentsId: number;
}

const initialState: CommentsState = {
  course: {},
  tutorial: {},
  quiz: {},
};

const newEntry = (isOpen: boolean): CommentsEntry => ({
  isOpen,
  showSubmitHeading: isOpen,
  parentIDs: [],
  comments: [],
});

/** The tree's "0:0" item: base64 of the comma-separated container ids the next fetches start from. */
const extractParentIds = (comments: CommentItem[]): number[] => {
  const special = comments.find((c) => String(c.id) === '0:0');
  if (!special?.body) return [];
  try {
    return atob(special.body)
      .split(',')
      .map((part) => Number(part))
      .filter((n) => Number.isFinite(n));
  } catch {
    return [];
  }
};

/** Equal molds (the same comment under several accounts, e.g. planted ones) show once. */
const moldKey = (c: CommentItem) =>
  `${c.contentType}:${c.commentId ?? parseCommentId(String(c.id)).commentId}`;

const commentsSlice = createSlice({
  name: 'comments',
  initialState,
  reducers: {
    toggleCommentsOpen(state, action: PayloadAction<CommentsSection>) {
      const { _for, commentsId } = action.payload;
      const entry = state[_for][commentsId];
      if (!entry) {
        state[_for][commentsId] = newEntry(true);
        return;
      }
      entry.isOpen = !entry.isOpen;
      entry.showSubmitHeading = entry.isOpen;
    },
    toggleSubmitHeading(state, action: PayloadAction<CommentsSection>) {
      const { _for, commentsId } = action.payload;
      const entry = state[_for][commentsId];
      if (entry) entry.showSubmitHeading = !entry.showSubmitHeading;
    },
    /** Select / unselect comments (hasMoreReplies): avatar clicks and the heading's select / unselect all. */
    setCommentsSelected(state, action: PayloadAction<CommentsSection & { ids: string[]; selected: boolean }>) {
      const { _for, commentsId, ids, selected } = action.payload;
      const wanted = new Set(ids.map(String));
      state[_for][commentsId]?.comments.forEach((comment) => {
        if (wanted.has(String(comment.id))) comment.hasMoreReplies = selected;
      });
    },
    /** Heading icon: the read mode after `current` (the section's effective one); no refetch (the next fetches use it). */
    cycleCommentsReadMode(state, action: PayloadAction<CommentsSection & { current: CommentsReadMode }>) {
      const { _for, commentsId, current } = action.payload;
      const entry = (state[_for][commentsId] ??= newEntry(false));
      entry.readMode = nextCommentsReadMode(current);
    },
    /** Heading loaders: a queue of body fetches started (1) or ended (-1), see bodyFetching. */
    countCommentsBodyFetch(
      state,
      action: PayloadAction<CommentsSection & { source: CommentsBodyFetchSource; step: 1 | -1 }>,
    ) {
      const { _for, commentsId, source, step } = action.payload;
      const entry = state[_for][commentsId];
      if (!entry) return;
      const counts = (entry.bodyFetching ??= { auto: 0, selected: 0 });
      const key = source === 'selected' ? 'selected' : 'auto';
      counts[key] = Math.max(0, counts[key] + step);
    },
    /**
     * Heading's x badge: drops every comment of this content from the store (nothing is deleted on the
     * server). parentIDs stay, and isOpen goes back to undefined so the next open refetches.
     */
    clearContentComments(state, action: PayloadAction<CommentsSection>) {
      const { _for, commentsId } = action.payload;
      const entry = state[_for][commentsId];
      if (!entry) return;
      entry.isOpen = undefined;
      entry.showSubmitHeading = false;
      entry.comments = [];
      delete entry.readKeys;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(signedOut, () => initialState);
    builder.addCase(clearData, () => initialState);
    builder.addCase(fetchCommentsTree.fulfilled, (state, action) => {
      const { _for, commentsId, userId, readKey } = action.meta.arg;
      const entry = state[_for][commentsId];
      // Signed out or cleared meanwhile.
      if (!entry || entry.isOpen === undefined) return;
      entry.parentIDs = [...new Set([...entry.parentIDs, ...extractParentIds(action.payload)])];
      entry.showSubmitHeading = entry.isOpen;
      // One reader per parent, the last one: after a switch the next read starts over, or a comment only that
      // reader sees, posted before the latest one loaded, would never come.
      const readParent = readKey && readParentOf(readKey);
      if (readKey && readParent)
        entry.readKeys = [...(entry.readKeys ?? []).filter((key) => readParentOf(key) !== readParent), readKey];
      const ids = new Set(entry.comments.map((c) => String(c.id)));
      const molds = new Set(entry.comments.map(moldKey));
      // Tree rows are skeletons: never let one replace a comment already here, or its body would be wiped.
      for (const comment of action.payload) {
        const id = String(comment.id);
        if (id === '0:0' || ids.has(id) || molds.has(moldKey(comment))) continue;
        ids.add(id);
        molds.add(moldKey(comment));
        // Replies come back under the anonymous user (-1:<comment id>); the parent's own id has its user's.
        const parentNum = userId && comment.parentId?.startsWith('-1:') ? Number(comment.parentId.slice(3)) : 0;
        entry.comments.push(parentNum > 0 ? { ...comment, parentId: `${userId}:${parentNum}` } : comment);
      }
    });
    // Failed: "show more comments" comes back, so it can be retried.
    builder.addCase(fetchCommentsTree.rejected, (state, action) => {
      const { _for, commentsId } = action.meta.arg;
      const entry = state[_for][commentsId];
      if (entry) entry.showSubmitHeading = !!entry.isOpen;
    });
    builder.addCase(fetchCommentsBody.fulfilled, (state, action) => {
      const { _for, commentsId } = action.meta.arg;
      const entry = state[_for][commentsId];
      if (!entry) return;
      for (const incoming of action.payload) {
        const existing = entry.comments.find((c) => String(c.id) === String(incoming.id));
        if (existing) Object.assign(existing, incoming);
      }
      // The body's title says what the comment answers: its skeleton may have come under the wrong parent.
      entry.comments = placeByTitle(
        entry.comments,
        new Set(action.payload.map((comment) => String(comment.id))),
        { type: _for, id: commentsId },
      );
    });
  },
});

export const {
  toggleCommentsOpen,
  toggleSubmitHeading,
  setCommentsSelected,
  cycleCommentsReadMode,
  countCommentsBodyFetch,
  clearContentComments,
} = commentsSlice.actions;

const EMPTY_COMMENTS: CommentItem[] = [];

export const selectCommentsFor =
  (_for: CommentsFor, commentsId: number) =>
    (state: RootState): CommentItem[] =>
      state.comments[_for]?.[commentsId]?.comments ?? EMPTY_COMMENTS;

export const selectIsCommentsOpen =
  (_for: CommentsFor, commentsId: number) =>
    (state: RootState): boolean | undefined =>
      state.comments[_for]?.[commentsId]?.isOpen;

export const selectShouldShowSubmitHeading =
  (_for: CommentsFor, commentsId: number) =>
    (state: RootState): boolean =>
      state.comments[_for]?.[commentsId]?.showSubmitHeading ?? false;

/** Select a single comment by id. Use in a component so only that row re-renders when the comment changes. */
export const selectCommentById =
  (_for: CommentsFor, commentsId: number, id: string) =>
    (state: RootState): CommentItem | undefined =>
      state.comments[_for]?.[commentsId]?.comments?.find(
        (c) => String(c.id) === String(id)
      );

export default commentsSlice.reducer;
