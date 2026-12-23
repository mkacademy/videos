import type { RootState } from '../store/types';
import type { CommentsFor } from '../store/slices/commentsSlice';

export interface CommentReadSessionFields {
  mailer?: number | null;
  curToken: string | null;
  mutateRole: string | null;
}

/**
 * How a comments section reads (skeletons and bodies):
 * - `role`: token + public view, everything the active role can see plus the caller's own rows;
 * - `mine`: token + private view, the caller's own comments only;
 * - `incognito`: no token, what a signed-out reader sees.
 */
export type CommentsReadMode = 'role' | 'mine' | 'incognito';

/** Click order of the heading icon. */
const NEXT_READ_MODE: Record<CommentsReadMode, CommentsReadMode> = {
  role: 'mine',
  mine: 'incognito',
  incognito: 'role',
};

export const nextCommentsReadMode = (mode: CommentsReadMode): CommentsReadMode => NEXT_READ_MODE[mode];

/** `isPrivateView` of a comments read; the app's own private toggle (session.isPrivate) plays no part. */
export const isPrivateCommentsRead = (mode: CommentsReadMode): boolean => mode === 'mine';

/**
 * Session fields a comments read (tree or body) sends. Incognito reads go out anonymous:
 * no token or role, and no mailer key at all, so the warehouse answers with anonymous visibility.
 */
export const commentReadSessionFields = (
  session: { curMailer: number; curToken?: string | null; fetchRole?: string | null },
  mode: CommentsReadMode,
): CommentReadSessionFields => (
  mode === 'incognito'
    ? { curToken: null, mutateRole: null }
    : { mailer: session.curMailer, curToken: session.curToken ?? null, mutateRole: session.fetchRole ?? null }
);

/**
 * A comments section's read mode. Signed out: always incognito. Else its own heading icon
 * (commentsSlice `readMode`) when clicked, else `role`, or incognito while the app itself is.
 */
export const effectiveCommentsReadMode = (
  state: Pick<RootState, 'session' | 'comments'>,
  _for: CommentsFor,
  commentsId: number,
): CommentsReadMode => {
  if (!state.session.authenticated || !state.session.curToken) return 'incognito';
  return state.comments?.[_for]?.[commentsId]?.readMode ?? (state.session.isIncognito ? 'incognito' : 'role');
};

/**
 * Names one tree read of a section: who reads (mode, role, mailer) and under which parent (`root`, or a
 * comment's composite id). commentsSlice `readKeys` keeps the last one completed under each parent: only
 * repeating it may page from the latest comment loaded, since another reader's comments say nothing about
 * the older ones this one sees.
 */
export const commentsReadKey = (
  session: { curMailer: number; fetchRole?: string | null },
  mode: CommentsReadMode,
  parent: string,
): string => (
  mode === 'incognito'
    ? `incognito|${parent}`
    : `${mode}|${session.fetchRole ?? ''}|${session.curMailer}|${parent}`
);

/** The parent a commentsReadKey names: `root`, or the composite id of the comment whose replies were read. */
export const readParentOf = (readKey: string): string => readKey.slice(readKey.lastIndexOf('|') + 1);
