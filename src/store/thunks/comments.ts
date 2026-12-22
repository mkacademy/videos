import type { AppDispatch, RootState } from '../types';
import { parseCommentId, type CommentItem } from '../../types/comments';
import {
  getLatestChildCommentSelection,
  getLatestRootCommentSelection,
} from '../../library/commentsMiddlewareUtils';
import {
  getFiltersInstructionsTreePayload,
  getSiftersDashboardsTreePayload,
  getSiftersDashboardsTreeReplyPayload,
  getSiftersFiltersTreePayload,
  getSiftersFiltersTreeReplyPayload,
  getSiftersHighersiftersTreePayload,
  getSiftersHighersiftersTreeReplyPayload,
  getSiftersInstructionsTreePayload,
  type CommentsTreePayloadResult,
  type CommentsTreeReplyArgs,
  type CommentsTreeRootArgs,
} from '../../library/commentsTreePayloads';
import {
  commentReadSessionFields,
  commentsReadKey,
  effectiveCommentsReadMode,
  isPrivateCommentsRead,
} from '../../library/commentsReadMode';
import { commentBodyPathFor, type CommentsBodyPath } from '../../library/comments-api-body';
import { countCommentsBodyFetch, type CommentsFor } from '../slices/commentsSlice';
import {
  fetchCommentsBody,
  fetchCommentsTree,
  type CommentsBodyFetchSource,
  type FetchCommentsTreeArg,
} from './commentsRequests';

type AppThunk<R> = (dispatch: AppDispatch, getState: () => RootState) => R;

/** Wait before each queue of comment body requests (the heading shows loading.gif meanwhile). */
export const COMMENTS_FETCH_DELAY_MS = 2000;

const sectionComments = (state: RootState, _for: CommentsFor, commentsId: number): CommentItem[] =>
  state.comments[_for]?.[commentsId]?.comments ?? [];

/** The section's last read under that parent was this one (see commentsReadKey). */
const hasRead = (state: RootState, _for: CommentsFor, commentsId: number, readKey: string): boolean =>
  !!state.comments[_for]?.[commentsId]?.readKeys?.includes(readKey);

const hasBody = (comment: CommentItem) => typeof comment.body === 'string' && comment.body.length > 0;

/**
 * Body fetches for `comments`, one comment per request and one request at a time: the warehouse only
 * returns a full image / zip payload (not just its mime type) when take is 1. Each comment is read under
 * the section's read mode (effectiveCommentsReadMode). The queue waits COMMENTS_FETCH_DELAY_MS once; a
 * failed request does not stop the rest, and a comment cleared meanwhile is skipped. Returns how many
 * comments were queued.
 */
const fetchBodies = (
  _for: CommentsFor,
  commentsId: number,
  comments: CommentItem[],
  source: CommentsBodyFetchSource,
): AppThunk<number> => (dispatch, getState) => {
  const queue = new Map<string, { path: CommentsBodyPath; userId: number; commentId: number }>();
  for (const { id, userRole, contentType, userId, commentId } of comments) {
    if (!userRole
      || !contentType
      || typeof userId !== 'number'
      || typeof commentId !== 'number'
      || userId === commentId
      || commentId < 1
      || userId < 1) continue;
    queue.set(String(id), { path: commentBodyPathFor(userRole, contentType), userId, commentId });
  }
  if (queue.size === 0) return 0;

  const fetchOneByOne = async () => {
    // The heading's loader spins for the whole queue, not per request.
    dispatch(countCommentsBodyFetch({ _for, commentsId, source, step: 1 }));
    try {
      await new Promise((resolve) => { setTimeout(resolve, COMMENTS_FETCH_DELAY_MS); });
      for (const [id, { path, userId, commentId }] of queue) {
        const state = getState();
        if (!sectionComments(state, _for, commentsId).some((c) => String(c.id) === id)) continue;
        const readMode = effectiveCommentsReadMode(state, _for, commentsId);
        await dispatch(fetchCommentsBody({
          _for,
          commentsId,
          path,
          payload: {
            args: {
              take: 1,
              skip: 0,
              parentIds: [userId],
              childIds: [commentId],
              isPrivateView: isPrivateCommentsRead(readMode),
            },
            ...commentReadSessionFields(state.session, readMode),
          },
        }));
      }
    } finally {
      dispatch(countCommentsBodyFetch({ _for, commentsId, source, step: -1 }));
    }
  };
  void fetchOneByOne();
  return queue.size;
};

/** A tree's skeletons, then the bodies of those not loaded yet (loaded ones keep theirs). */
const fetchTreeThenBodies = (arg: FetchCommentsTreeArg): AppThunk<Promise<void>> => async (dispatch, getState) => {
  const { _for, commentsId } = arg;
  const result = await dispatch(fetchCommentsTree(arg));
  if (!fetchCommentsTree.fulfilled.match(result)) return;
  const fetchedIds = new Set(result.payload.map((c) => String(c.id)));
  const skeletons = sectionComments(getState(), _for, commentsId)
    .filter((c) => fetchedIds.has(String(c.id)) && !hasBody(c));
  dispatch(fetchBodies(_for, commentsId, skeletons, 'auto'));
};

/** Root comments tree of each area: one request covers bosses, minions and underbosses. */
const ROOT_TREE_BY_FOR: Record<CommentsFor, (args: CommentsTreeRootArgs) => CommentsTreePayloadResult> = {
  tutorial: getSiftersFiltersTreePayload,
  course: getSiftersHighersiftersTreePayload,
  quiz: getSiftersDashboardsTreePayload,
};

/** The section's root comments: the first ones, or the next ones once some are loaded. */
export const fetchRootComments = (_for: CommentsFor, commentsId: number): AppThunk<Promise<void>> =>
  async (dispatch, getState) => {
    const state = getState();
    const readMode = effectiveCommentsReadMode(state, _for, commentsId);
    const readKey = commentsReadKey(state.session, readMode, 'root');
    const { path, payload } = ROOT_TREE_BY_FOR[_for]({
      getState,
      commentsId,
      parentIDs: state.comments[_for]?.[commentsId]?.parentIDs ?? [],
      // Only newer comments once this reader has read the section; the first read takes them all.
      latestRootCommentItems: hasRead(state, _for, commentsId, readKey)
        ? getLatestRootCommentSelection({
          entryComments: sectionComments(state, _for, commentsId),
          rootParentCommentId: commentsId,
        })
        : {},
      readMode,
    });
    await dispatch(fetchTreeThenBodies({ _for, commentsId, path, payload, readKey }));
  };

/** Reply tree under a comment, by that comment's content type. */
const REPLY_TREE_BY_TYPE: Record<
  CommentItem['contentType'],
  (_for: CommentsFor) => (args: CommentsTreeReplyArgs) => CommentsTreePayloadResult
> = {
  message: (_for) => (_for === 'tutorial' ? getFiltersInstructionsTreePayload : getSiftersInstructionsTreePayload),
  tutorial: () => getSiftersFiltersTreeReplyPayload,
  course: () => getSiftersHighersiftersTreeReplyPayload,
  quiz: () => getSiftersDashboardsTreeReplyPayload,
};

/** The replies of one comment, unless the store already has some (they only need showing). */
export const fetchCommentReplies = (
  _for: CommentsFor,
  commentsId: number,
  comment: CommentItem,
): AppThunk<Promise<void>> => async (dispatch, getState) => {
  const state = getState();
  const parentIDs = state.comments[_for]?.[commentsId]?.parentIDs ?? [];
  const buildReplyTree = REPLY_TREE_BY_TYPE[comment.contentType]?.(_for);
  if (parentIDs.length === 0 || !buildReplyTree) return;
  const id = String(comment.id);
  if (sectionComments(state, _for, commentsId).some((c) => c.parentId === id)) return;
  const { commentId, userId } = parseCommentId(id);
  const readMode = effectiveCommentsReadMode(state, _for, commentsId);
  const readKey = commentsReadKey(state.session, readMode, id);
  const { path, payload } = buildReplyTree({
    getState,
    commentId,
    parentIDs,
    latestChildrenCommentItems: hasRead(state, _for, commentsId, readKey)
      ? getLatestChildCommentSelection({
        entryComments: sectionComments(state, _for, commentsId),
        parentIdComposite: id,
      })
      : {},
    readMode,
  });
  await dispatch(fetchTreeThenBodies({ _for, commentsId, userId, path, payload, readKey }));
};

/** Heading refresh: the selected comments' bodies again, skeleton or not. */
export const refreshSelectedBodies = (_for: CommentsFor, commentsId: number): AppThunk<number> =>
  (dispatch, getState) => dispatch(fetchBodies(
    _for, commentsId, sectionComments(getState(), _for, commentsId).filter((c) => c.hasMoreReplies), 'selected'));

/** Heading rescan: the bodies of this section's skeletons. Returns how many it queued. */
export const rescanSkeletons = (_for: CommentsFor, commentsId: number): AppThunk<number> =>
  (dispatch, getState) => dispatch(fetchBodies(
    _for, commentsId, sectionComments(getState(), _for, commentsId).filter((c) => !hasBody(c)), 'rescan'));
