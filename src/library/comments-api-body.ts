/**
 * Comments body API – paths and payload of /api/commentsbody (one route per author role × content
 * table). Endpoints are POST. This app only reads comments; the write paths live in studio.
 */
import { getBaseUrl } from '../utils';
import type { CommentItem } from '../types/comments';
import type { CommentReadSessionFields } from './commentsReadMode';
import type { CommentContentQuery } from './comments-api-trees';

export const COMMENTSBODY_API_BASE = '/api/commentsbody';

export const commentsbodyPath = (path: CommentsBodyPath) => `${getBaseUrl()}${COMMENTSBODY_API_BASE}${path}`;

const ROLE_SEGMENT = { b: 'bosses', u: 'underbosses', m: 'minions' } as const;
const KIND_SEGMENT = {
  quiz: 'dashboards',
  course: 'sifters',
  tutorial: 'filters',
  message: 'instructions',
} as const;

type Values<T> = T[keyof T];
export type CommentsBodyPath = `/${Values<typeof ROLE_SEGMENT>}/${Values<typeof KIND_SEGMENT>}`;

export const commentBodyPathFor = (
  userRole: CommentItem['userRole'],
  contentType: CommentItem['contentType'],
): CommentsBodyPath => `/${ROLE_SEGMENT[userRole]}/${KIND_SEGMENT[contentType]}`;

export type CommentbodyArgs = CommentReadSessionFields & { args: CommentContentQuery };
