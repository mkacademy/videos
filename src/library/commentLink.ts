import { LOADING_DEEP_LINK_PAIRS } from '../loadingRouteUtils';
import type { CommentContentType } from '../types/comments';
import type { CommentPayload } from './commentPayload';

export type LinkSubdomain = 'images' | 'videos';

const BASE_URLS: Record<LinkSubdomain, { dev: string; prod: string }> = {
  images: { dev: 'http://localhost:3001', prod: 'https://images.mkacademy.ca' },
  videos: { dev: 'http://localhost:3002', prod: 'https://videos.mkacademy.ca' },
};

const isLocalDevHost = (): boolean =>
  /^(localhost$|127\.0\.0\.1$|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(window.location.hostname);

/** The comment whose content a link opens. */
export interface CommentLinkTarget {
  contentType: CommentContentType;
  commentId?: number;
  payload: Pick<CommentPayload, 'rootIds'>;
}

/** Only saved tutorial / course / quiz comments have a page in images and videos (widgets don't). */
export const hasCommentLink = ({ contentType, commentId }: Omit<CommentLinkTarget, 'payload'>): boolean =>
  contentType !== 'message' && commentId !== undefined && commentId > 0;

/**
 * Opens a comment's content in images or videos: a tutorial / course / quiz comment has the same id as the
 * session item it becomes once joined, e.g. `?tutorials=12`. With a single item, that item opens too.
 */
export const buildCommentLink = (
  subdomain: LinkSubdomain,
  { contentType, commentId, payload }: CommentLinkTarget,
): string => {
  const url = new URL(BASE_URLS[subdomain][isLocalDevHost() ? 'dev' : 'prod']);
  const pair = LOADING_DEEP_LINK_PAIRS.find(({ webapp }) => webapp === contentType);
  if (!pair || commentId === undefined) return url.toString();
  url.searchParams.set(pair.zipper, String(commentId));
  if (payload.rootIds.length === 1) url.searchParams.set(pair.webapp, String(payload.rootIds[0]));
  return url.toString();
};
