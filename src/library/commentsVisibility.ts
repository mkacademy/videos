/** A comment body of just `~`: deleted by its author while it still had replies (shown as "(comment deleted)"). */
export const DELETED_COMMENT_BODY = '~';

export const isDeletedCommentBody = (body: string | undefined | null): boolean =>
  (body ?? '').trim() === DELETED_COMMENT_BODY;
