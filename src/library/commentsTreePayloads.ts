/**
 * Request bodies for the comments-tree endpoints (see comments-api-trees.ts). One body covers the
 * bosses, minions and underbosses trees: every role's resolver queries sit next to the shared ones.
 */
import type { LatestCommentItemsByAuthorAndContentType } from './commentsMiddlewareUtils';
import { buildCommentContentQueryFromLatestGroups } from './commentsMiddlewareUtils';
import {
  COMMENTS_TREE_PATHS,
  type CommentContentQuery,
  type CommentsTreePath,
  type CommentsTreePayload,
  type CommentsTreeQueries,
} from './comments-api-trees';
import { commentReadSessionFields, isPrivateViewOf } from './commentsReadMode';
import type { RootState } from '../store/types';
import type { CommentAuthorType } from '../types/comments';

export interface CommentsTreePayloadResult {
  path: CommentsTreePath;
  payload: CommentsTreePayload;
}

/** Root trees: a quiz / course / tutorial (or widgets formation) container. */
export interface CommentsTreeRootArgs {
  latestRootCommentItems: LatestCommentItemsByAuthorAndContentType;
  getState: () => RootState;
  parentIDs: number[];
  commentsId: number;
  /** The section's read mode (effectiveCommentsIncognito). */
  isIncognito: boolean;
}

/** Reply trees: the children of one comment. */
export interface CommentsTreeReplyArgs {
  latestChildrenCommentItems: LatestCommentItemsByAuthorAndContentType;
  getState: () => RootState;
  parentIDs: number[];
  commentId: number;
  /** The section's read mode (effectiveCommentsIncognito). */
  isIncognito: boolean;
}

interface RoleNames {
  /** Bosses / Minions / Underbosses */
  R: string;
  /** bosses / minions / underbosses */
  r: string;
  authorKey: CommentAuthorType;
}

const ROLES: RoleNames[] = [
  { R: 'Bosses', r: 'bosses', authorKey: 'b' },
  { R: 'Minions', r: 'minions', authorKey: 'm' },
  { R: 'Underbosses', r: 'underbosses', authorKey: 'u' },
];

const DEFAULT_QUERY: CommentContentQuery = { isPrivateView: false };

/**
 * Shared queries plus, for each role, the queries `perRole` returns given that role's names and its
 * freight (the latest comments that role authored, from `groups`).
 */
function buildPayload(
  getState: () => RootState,
  isIncognito: boolean,
  groups: LatestCommentItemsByAuthorAndContentType,
  shared: CommentsTreeQueries,
  perRole: (role: RoleNames, freight: CommentContentQuery) => CommentsTreeQueries,
): CommentsTreePayload {
  const { session } = getState();
  const isPrivateView = isPrivateViewOf(isIncognito, session.isPrivate);
  const queries: CommentsTreeQueries = { ...shared };
  ROLES.forEach((role) => {
    const freight = buildCommentContentQueryFromLatestGroups({ groups, authorKey: role.authorKey, isPrivateView });
    Object.assign(queries, perRole(role, freight));
  });
  return {
    ...queries,
    ...commentReadSessionFields(session, isIncognito),
  };
}

/** `{r}Instructions`, `{r}Dashboards`, `{r}Sifters`, `{r}Filters` all carry the role's freight. */
const contentFreight = ({ r }: RoleNames, freight: CommentContentQuery): CommentsTreeQueries => ({
  [`${r}Instructions`]: freight,
  [`${r}Dashboards`]: freight,
  [`${r}Sifters`]: freight,
  [`${r}Filters`]: freight,
});

const lowersifters = (parentIDs: number[], commentsId: number): CommentContentQuery => ({
  search: parentIDs.length === 0 ? `container_${commentsId}_comments` : null,
  childIds: parentIDs,
  isPrivateView: false,
});

// --- Root trees (via-instructions entrypoints) ---

/** Quiz (and widgets formation) root tree. */
export function getSiftersDashboardsTreePayload({
  latestRootCommentItems, getState, parentIDs, commentsId, isIncognito,
}: CommentsTreeRootArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, isIncognito, latestRootCommentItems, {
    siftersLowersifters: lowersifters(parentIDs, commentsId),
    siftersDashboards: { parentIds: parentIDs, isPrivateView: false, childIds: [commentsId] },
  }, (role, freight) => ({
    [`dashboards${role.R}`]: DEFAULT_QUERY,
    [`instructions${role.R}`]: freight,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaInstructions.entrypoints.siftersDashboards, payload };
}

/** Tutorial root tree. */
export function getSiftersFiltersTreePayload({
  latestRootCommentItems, getState, parentIDs, commentsId, isIncognito,
}: CommentsTreeRootArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, isIncognito, latestRootCommentItems, {
    siftersLowersifters: lowersifters(parentIDs, commentsId),
    siftersFilters: { isPrivateView: false, childIds: [commentsId] },
  }, (role, freight) => ({
    [`filters${role.R}`]: DEFAULT_QUERY,
    [`instructions${role.R}`]: DEFAULT_QUERY,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaInstructions.entrypoints.siftersFilters, payload };
}

/** Course root tree. */
export function getSiftersHighersiftersTreePayload({
  latestRootCommentItems, getState, parentIDs, commentsId, isIncognito,
}: CommentsTreeRootArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, isIncognito, latestRootCommentItems, {
    siftersLowersifters: lowersifters(parentIDs, commentsId),
    siftersHighersifters: { isPrivateView: false, childIds: [commentsId] },
  }, (role, freight) => ({
    [`sifters${role.R}`]: DEFAULT_QUERY,
    [`instructions${role.R}`]: DEFAULT_QUERY,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaInstructions.entrypoints.siftersHighersifters, payload };
}

// --- Reply trees ---

const replyRoot = (parentIDs: number[], commentId: number): CommentContentQuery => ({
  parentIds: parentIDs,
  isPrivateView: false,
  childIds: [commentId],
});

/** Replies under a tutorial's message. */
export function getFiltersInstructionsTreePayload({
  latestChildrenCommentItems, getState, parentIDs, commentId, isIncognito,
}: CommentsTreeReplyArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, isIncognito, latestChildrenCommentItems, {
    filtersInstructions: replyRoot(parentIDs, commentId),
  }, (role, freight) => ({
    [`instructions${role.R}`]: DEFAULT_QUERY,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaInstructions.filtersInstructions, payload };
}

/** Replies under a quiz's or course's (or widgets formation's) message. */
export function getSiftersInstructionsTreePayload({
  latestChildrenCommentItems, getState, parentIDs, commentId, isIncognito,
}: CommentsTreeReplyArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, isIncognito, latestChildrenCommentItems, {
    siftersInstructions: replyRoot(parentIDs, commentId),
  }, (role, freight) => ({
    [`instructions${role.R}`]: DEFAULT_QUERY,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaInstructions.siftersInstructions, payload };
}

/** Replies under a quiz comment. */
export function getSiftersDashboardsTreeReplyPayload({
  latestChildrenCommentItems, getState, parentIDs, commentId, isIncognito,
}: CommentsTreeReplyArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, isIncognito, latestChildrenCommentItems, {
    siftersDashboards: replyRoot(parentIDs, commentId),
  }, (role, freight) => ({
    [`dashboards${role.R}`]: DEFAULT_QUERY,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaDashboards.siftersDashboards, payload };
}

/** Replies under a tutorial comment. */
export function getSiftersFiltersTreeReplyPayload({
  latestChildrenCommentItems, getState, parentIDs, commentId, isIncognito,
}: CommentsTreeReplyArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, isIncognito, latestChildrenCommentItems, {
    siftersFilters: replyRoot(parentIDs, commentId),
  }, (role, freight) => ({
    [`filters${role.R}`]: DEFAULT_QUERY,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaFilters.siftersFilters, payload };
}

/** Replies under a course comment. */
export function getSiftersHighersiftersTreeReplyPayload({
  latestChildrenCommentItems, getState, parentIDs, commentId, isIncognito,
}: CommentsTreeReplyArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, isIncognito, latestChildrenCommentItems, {
    siftersHighersifters: replyRoot(parentIDs, commentId),
  }, (role, freight) => ({
    [`sifters${role.R}`]: DEFAULT_QUERY,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaSifters.siftersHighersifters, payload };
}
