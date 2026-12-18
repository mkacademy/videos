import type { RootState } from '../store/types';
import type { CommentsFor } from '../store/slices/commentsSlice';

/** Anonymous first, then public vs private. */
export const isPrivateViewOf = (isIncognito: boolean, isPrivate?: boolean | null): boolean =>
  !isIncognito && !!isPrivate;

export interface CommentReadSessionFields {
  mailer?: number | null;
  curToken: string | null;
  mutateRole: string | null;
}

/**
 * Session fields a comments read (tree or body) sends. Incognito reads go out anonymous: no token
 * or role, and no mailer key at all, so the warehouse answers with anonymous visibility.
 */
export const commentReadSessionFields = (
  session: { curMailer: number; curToken?: string | null; fetchRole?: string | null },
  isIncognito: boolean,
): CommentReadSessionFields => (
  isIncognito
    ? { curToken: null, mutateRole: null }
    : { mailer: session.curMailer, curToken: session.curToken ?? null, mutateRole: session.fetchRole ?? null }
);

/**
 * A comments section's read mode: its own heading toggle (commentsSlice `incognito`) when set, else
 * incognito (the default, signed in or not). Signed out there is no account to read as.
 */
export const effectiveCommentsIncognito = (
  state: Pick<RootState, 'session' | 'comments'>,
  _for: CommentsFor,
  commentsId: number,
): boolean => !state.session.authenticated || (state.comments[_for]?.[commentsId]?.incognito ?? true);
