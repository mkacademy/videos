import type { CommentContentType, CommentItem } from '../types/comments';
import { parseCommentId } from '../types/comments';

/** Letters of a short title: `mOnT_x7k2p9qa4z` is a message on a tutorial. */
const TYPE_LETTER: Record<CommentContentType, string> = {
  message: 'm',
  tutorial: 't',
  course: 'c',
  quiz: 'q',
};

const TYPE_BY_LETTER = Object.fromEntries(
  Object.entries(TYPE_LETTER).map(([type, letter]) => [letter, type]),
) as Record<string, CommentContentType>;

const SHORT_TITLE = /^([mtcq])On([MTCQ])_(\S.*)$/;
/** Titles saved before the short ones: one title for every comment of a kind, so a search can't single one out. */
const OLD_TITLE = /^(message|tutorial|course|quiz)On(Message|Tutorial|Course|Quiz)$/;

const SUFFIX_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SUFFIX_LENGTH = 10;

/** Longest title / tagname warehouse stores. */
export const COMMENT_TITLE_MAX_LENGTH = 100;

const titlePrefix = (type: CommentContentType, parentType: CommentContentType): string =>
  `${TYPE_LETTER[type]}On${TYPE_LETTER[parentType].toUpperCase()}_`;

/** getRandomValues also works on plain http (LAN) pages, unlike randomUUID. */
const randomSuffix = (): string =>
  Array.from(crypto.getRandomValues(new Uint32Array(SUFFIX_LENGTH)), (n) => SUFFIX_CHARS[n % SUFFIX_CHARS.length]).join('');

/** A new comment's title: what it is, what it answers, and a random suffix a search can find it by. */
export const commentTitle = (type: CommentContentType, parentType: CommentContentType): string =>
  titlePrefix(type, parentType) + randomSuffix();

export interface ParsedCommentTitle {
  type: CommentContentType;
  parentType: CommentContentType;
  /** Missing on an old title. */
  suffix?: string;
}

/** Reads a short or an old title; undefined for any other one. */
export function parseCommentTitle(title: string | undefined): ParsedCommentTitle | undefined {
  const short = SHORT_TITLE.exec(title ?? '');
  if (short) {
    return { type: TYPE_BY_LETTER[short[1]], parentType: TYPE_BY_LETTER[short[2].toLowerCase()], suffix: short[3] };
  }
  const old = OLD_TITLE.exec(title ?? '');
  return old
    ? { type: old[1] as CommentContentType, parentType: old[2].toLowerCase() as CommentContentType }
    : undefined;
}

/** What a comment answers, from its title (`mOnQ_...` answers a quiz); undefined for any other title. */
export const parentTypeFromTitle = (title: string | undefined): CommentContentType | undefined =>
  parseCommentTitle(title)?.parentType;

/** A title a search can single out: a short one, with its suffix. */
export const isSearchableTitle = (title: string | undefined): title is string =>
  parseCommentTitle(title)?.suffix !== undefined;

/** An old title as a new short one; any other title as is. */
export const upgradeTitle = (title: string): string => {
  const parsed = parseCommentTitle(title);
  return parsed && parsed.suffix === undefined ? commentTitle(parsed.type, parsed.parentType) : title;
};

/** Why `next` can't replace a comment's title, or null when it can: the prefix says what the comment answers. */
export const titleError = (next: string, current: string | undefined): string | null => {
  const parsed = parseCommentTitle(current);
  if (!parsed) return 'This comment\'s title can\'t be changed.';
  const prefix = titlePrefix(parsed.type, parsed.parentType);
  if (!next.startsWith(prefix)) return `The title must start with ${prefix}`;
  if (!isSearchableTitle(next)) return `Add some text right after ${prefix}`;
  if (next.length > COMMENT_TITLE_MAX_LENGTH) return `The title can't be longer than ${COMMENT_TITLE_MAX_LENGTH} characters`;
  return null;
};

/** The page a comments section is on: its content type (a widgets formation is a quiz) and id. */
export interface CommentsPage {
  type: CommentContentType;
  id: number;
}

/**
 * Puts the comments whose body just loaded (`loadedIds`) under the right parent. A skeleton only knows its
 * parent's number, and ids are unique per content type only, so it can come under message 5 while it answers
 * tutorial 5; its title says which. A reply whose parent is neither in the section nor the page belongs to
 * another page: it is left out, with the replies under it.
 */
export function placeByTitle(comments: CommentItem[], loadedIds: Set<string>, page: CommentsPage): CommentItem[] {
  const byId = new Map(comments.map((comment) => [String(comment.id), comment]));
  const strays = new Set<string>();
  const parentOf = new Map<string, string>();

  for (const comment of comments) {
    const id = String(comment.id);
    const type = loadedIds.has(id) ? parentTypeFromTitle(comment.sticker) : undefined;
    if (!type || !comment.parentId) continue;

    const { userId: parentUser, commentId: parentNumber } = parseCommentId(comment.parentId);
    const isTopLevel = parentUser < 0;
    if (isTopLevel ? type === page.type : byId.get(comment.parentId)?.contentType === type) continue;

    const parent = comments.find((c) =>
      c !== comment && c.contentType === type && parseCommentId(String(c.id)).commentId === parentNumber);
    if (parent) parentOf.set(id, String(parent.id));
    else if (type === page.type && parentNumber === page.id) parentOf.set(id, `-1:${page.id}`);
    else strays.add(id);
  }
  if (parentOf.size === 0 && strays.size === 0) return comments;

  const placed = comments.map((comment) => {
    const parentId = parentOf.get(String(comment.id));
    return parentId ? { ...comment, parentId } : comment;
  });
  if (strays.size === 0) return placed;

  // The replies under a stray go with it, however deep.
  for (let before = -1; before !== strays.size;) {
    before = strays.size;
    for (const comment of placed) {
      if (comment.parentId && strays.has(comment.parentId)) strays.add(String(comment.id));
    }
  }
  return placed.filter((comment) => !strays.has(String(comment.id)));
}
