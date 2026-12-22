import type { CommentContentType, CommentItem } from '../types/comments';
import { parseCommentId } from '../types/comments';

const PARENT_TYPE: Record<string, CommentContentType> = {
  Message: 'message',
  Tutorial: 'tutorial',
  Course: 'course',
  Quiz: 'quiz',
};

/** What a comment answers, from its title (`messageOnQuiz` answers a quiz); undefined for any other title. */
export function parentTypeFromTitle(title: string | undefined): CommentContentType | undefined {
  const match = /^(?:message|tutorial|course|quiz)On(Message|Tutorial|Course|Quiz)$/.exec(title ?? '');
  return match ? PARENT_TYPE[match[1]] : undefined;
}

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
