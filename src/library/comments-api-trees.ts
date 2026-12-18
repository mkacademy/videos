/**
 * Comments API – comment tree paths and payload types (CommentsTreeController).
 * Base: /api/comments. All tree routes are POST.
 *
 * Each route answers with the bosses, minions and underbosses CommentItems of one tree in a single
 * request, so its body carries every role's resolver queries (e.g. `dashboardsBosses`,
 * `dashboardsMinions`, `dashboardsUnderbosses`) next to the shared ones (e.g. `siftersDashboards`).
 */

import { getBaseUrl } from '../utils';

export const COMMENTS_API_BASE = '/api/comments';

export const commentsPath = (path: string) => `${getBaseUrl()}${COMMENTS_API_BASE}${path}`;

const TREE = '/comments-tree';

/**
 * Path segments for comments-tree endpoints.
 * – viaInstructions.entrypoints: quiz / tutorial / course root trees (with the siftersLowersifters wrapper).
 * – viaInstructions.filtersInstructions / siftersInstructions: replies under a message.
 * – viaDashboards / viaSifters / viaFilters: replies under a quiz / course / tutorial comment.
 */
export const COMMENTS_TREE_PATHS = {
  viaInstructions: {
    filtersInstructions: `/via-instructions/filters-instructions${TREE}`,
    siftersInstructions: `/via-instructions/sifters-instructions${TREE}`,
    entrypoints: {
      siftersDashboards: `/via-instructions/sifters-dashboards${TREE}`,
      siftersFilters: `/via-instructions/sifters-filters${TREE}`,
      siftersHighersifters: `/via-instructions/sifters-highersifters${TREE}`,
    },
  },
  viaDashboards: {
    siftersDashboards: `/via-dashboards/sifters-dashboards${TREE}`,
    siftersFilters: `/via-dashboards/sifters-filters${TREE}`,
    siftersHighersifters: `/via-dashboards/sifters-highersifters${TREE}`,
  },
  viaSifters: {
    siftersDashboards: `/via-sifters/sifters-dashboards${TREE}`,
    siftersFilters: `/via-sifters/sifters-filters${TREE}`,
    siftersHighersifters: `/via-sifters/sifters-highersifters${TREE}`,
  },
  viaFilters: {
    siftersDashboards: `/via-filters/sifters-dashboards${TREE}`,
    siftersFilters: `/via-filters/sifters-filters${TREE}`,
    siftersHighersifters: `/via-filters/sifters-highersifters${TREE}`,
  },
} as const;

export interface CommentContentQuery {
  take?: number | null;
  skip?: number | null;
  search?: string | null;
  isMutating?: boolean | null;
  childIds?: number[] | null;
  parentIds?: number[] | null;
  isPrivateView?: boolean | null;
}

/** Resolver name (e.g. `siftersDashboards`, `minionsInstructions`) → its ContentQuery. */
export type CommentsTreeQueries = Record<string, CommentContentQuery>;

export interface CommentsTreeSessionFields {
  /** Left out on incognito reads (commentReadSessionFields). */
  mailer?: number | null;
  curToken: string | null;
  mutateRole: string | null;
}

/** Body of a comments-tree request: the session fields plus every resolver's ContentQuery. */
export type CommentsTreePayload = CommentsTreeSessionFields & {
  [resolver: string]: CommentContentQuery | number | string | null | undefined;
};

type PathsOf<T> = { [K in keyof T]: T[K] extends string ? T[K] : PathsOf<T[K]> }[keyof T];

export type CommentsTreePath = PathsOf<typeof COMMENTS_TREE_PATHS>;
