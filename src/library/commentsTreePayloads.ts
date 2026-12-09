/**
 * Request bodies for the comments-tree root endpoints (see comments-api-trees.ts). One body covers the
 * bosses, minions and underbosses trees: every role's resolver queries sit next to the shared ones.
 */
import type { RootState } from '../store/types';
import type { LatestCommentItemsByAuthorAndContentType } from './commentsMiddlewareUtils';
import { buildCommentContentQueryFromLatestGroups } from './commentsMiddlewareUtils';
import {
  COMMENTS_TREE_PATHS,
  type CommentContentQuery,
  type CommentsTreePath,
  type CommentsTreePayload,
  type CommentsTreeQueries,
} from './comments-api-trees';
import type { CommentAuthorType } from '../types/comments';

export interface CommentsTreePayloadResult {
  path: CommentsTreePath;
  payload: CommentsTreePayload;
}

/** Root trees: a quiz / course / tutorial container. */
export interface CommentsTreeRootArgs {
  latestRootCommentItems: LatestCommentItemsByAuthorAndContentType;
  getState: () => RootState;
  parentIDs: number[];
  commentsId: number;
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
  groups: LatestCommentItemsByAuthorAndContentType,
  shared: CommentsTreeQueries,
  perRole: (role: RoleNames, freight: CommentContentQuery) => CommentsTreeQueries,
): CommentsTreePayload {
  const { session: { curMailer, curToken, mutateRole, isPrivate } } = getState();
  const queries: CommentsTreeQueries = { ...shared };
  ROLES.forEach((role) => {
    const freight = buildCommentContentQueryFromLatestGroups({
      groups,
      authorKey: role.authorKey,
      isPrivateView: isPrivate,
    });
    Object.assign(queries, perRole(role, freight));
  });
  return {
    ...queries,
    mailer: curMailer,
    curToken: curToken ?? null,
    mutateRole: mutateRole ?? null,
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

/** Quiz root tree. */
export function getSiftersDashboardsTreePayload({
  latestRootCommentItems, getState, parentIDs, commentsId,
}: CommentsTreeRootArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, latestRootCommentItems, {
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
  latestRootCommentItems, getState, parentIDs, commentsId,
}: CommentsTreeRootArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, latestRootCommentItems, {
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
  latestRootCommentItems, getState, parentIDs, commentsId,
}: CommentsTreeRootArgs): CommentsTreePayloadResult {
  const payload = buildPayload(getState, latestRootCommentItems, {
    siftersLowersifters: lowersifters(parentIDs, commentsId),
    siftersHighersifters: { isPrivateView: false, childIds: [commentsId] },
  }, (role, freight) => ({
    [`sifters${role.R}`]: DEFAULT_QUERY,
    [`instructions${role.R}`]: DEFAULT_QUERY,
    ...contentFreight(role, freight),
  }));
  return { path: COMMENTS_TREE_PATHS.viaInstructions.entrypoints.siftersHighersifters, payload };
}
