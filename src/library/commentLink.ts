import { LOADING_DEEP_LINK_PAIRS } from '../loadingRouteUtils';
import { Buffer } from 'buffer';
import type { CommentContentType } from '../types/comments';
import { isSearchableTitle } from './commentParentType';
import type { CommentPayload } from './commentPayload';
import type { ZipPayloadKind } from './EncodingVerifierUtils';

export type LinkSubdomain = 'images' | 'videos';
/** Apps that find a comment's content by searching its title. */
export type SearchSubdomain = 'archive' | 'studio';

const BASE_URLS: Record<LinkSubdomain | SearchSubdomain, { dev: string; prod: string }> = {
  images: { dev: 'http://localhost:3001', prod: 'https://images.mkacademy.ca' },
  videos: { dev: 'http://localhost:3002', prod: 'https://videos.mkacademy.ca' },
  archive: { dev: 'http://localhost:3006', prod: 'https://archive.mkacademy.ca' },
  studio: { dev: 'http://localhost:3000', prod: 'https://studio.mkacademy.ca' },
};

const isLocalDevHost = (): boolean =>
  /^(localhost$|127\.0\.0\.1$|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(window.location.hostname);

const baseUrl = (subdomain: LinkSubdomain | SearchSubdomain): string =>
  BASE_URLS[subdomain][isLocalDevHost() ? 'dev' : 'prod'];

/** The comment whose content a link opens. */
export interface CommentLinkTarget {
  contentType: CommentContentType;
  commentId?: number;
  /** Its title on the server; undefined while a new one is not saved. */
  title?: string;
  payload: Pick<CommentPayload, 'rootIds' | 'kind'>;
}

/** What a comment's content is: the comment's own type, or widgets for a message that carries some. */
export const commentPayloadKind = (contentType: CommentContentType, kind: ZipPayloadKind): ZipPayloadKind | null => {
  if (contentType !== 'message') return contentType;
  return kind === 'widgets' ? kind : null;
};

/** Only saved comments with content open in the other apps. */
export const hasCommentLink = ({ contentType, commentId, payload }: CommentLinkTarget): boolean =>
  commentPayloadKind(contentType, payload.kind) !== null && commentId !== undefined && commentId > 0;

/**
 * Opens a comment's content in images or videos: a tutorial / course / quiz comment has the same id as the
 * session item it becomes once joined, e.g. `?tutorials=12`. With a single item, that item opens too.
 */
export const buildCommentLink = (
  subdomain: LinkSubdomain,
  { contentType, commentId, payload }: CommentLinkTarget,
): string => {
  const url = new URL(baseUrl(subdomain));
  const pair = LOADING_DEEP_LINK_PAIRS.find(({ webapp }) => webapp === contentType);
  if (!pair || commentId === undefined) return url.toString();
  url.searchParams.set(pair.zipper, String(commentId));
  if (payload.rootIds.length === 1) url.searchParams.set(pair.webapp, String(payload.rootIds[0]));
  return url.toString();
};

/** The route a search looks in, per kind: a widgets comment becomes a session, the others an item of one. */
const SEARCH_ROUTES: Record<ZipPayloadKind, string> = {
  widgets: 'dashboardsinstructions',
  tutorial: 'instructionsfilters',
  course: 'instructionssifters',
  quiz: 'instructionsdashboards',
};

/**
 * Finds a comment's content in archive or studio by its title, e.g. `/convolution/quiz?cs=...`. Null when the
 * title can't single it out: an old one (`messageOnQuiz`), or a new one that is not saved yet.
 */
export const buildCommentSearchLink = (
  subdomain: SearchSubdomain,
  { contentType, title, payload }: CommentLinkTarget,
): string | null => {
  const kind = commentPayloadKind(contentType, payload.kind);
  if (!kind || !isSearchableTitle(title)) return null;
  const url = new URL(`/convolution/${kind}`, baseUrl(subdomain));
  url.searchParams.set('cs', Buffer.from(JSON.stringify({ [SEARCH_ROUTES[kind]]: { search: title } })).toString('base64'));
  return url.toString();
};
