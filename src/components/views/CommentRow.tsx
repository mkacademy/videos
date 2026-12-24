import React from 'react';
import { useSelector } from 'react-redux';
import { avatars } from '../../library/commsUtils';
import type { CommentAuthorType, CommentItem } from '../../types/comments';
import { selectCommentById, type CommentsFor } from '../../store/slices/commentsSlice';
import { isDeletedCommentBody } from '../../library/commentsVisibility';
import { commentPayload, payloadCountLabel, payloadSentence } from '../../library/commentPayload';
import { commentPayloadKind, hasCommentLink } from '../../library/commentLink';
import { isValidDataUrl } from '../../library/imageUtils';
import { placeholder } from '../../utils';
import { statusColor } from '../../library/statusColor';
import * as styles from '../../styles/comments.module.css';
import LinkifiedText from '../LinkifiedText';
import OpenContentDialog from './OpenContentDialog';

const getAvatarForComment = (type: CommentAuthorType): string => avatars[type];

/** Background of a comment that carries a payload. */
const KIND_CLASS = {
  tutorial: styles['kind_tutorial'],
  course: styles['kind_course'],
  quiz: styles['kind_quiz'],
  widgets: styles['kind_widgets'],
} as const;

const COMMENT_BODY_DISPLAY_MAX_LEN = 200;

/** Props for a single comment row. Primitives + stable callbacks so React.memo can skip re-renders when only another comment changes. */
export interface CommentRowProps {
  _for: CommentsFor;
  commentsId: number;
  commentId: string;
  depth: number;
  /** Number of replies in the collapsed "run" for this comment (structural, from buildDisplayItems). Above 0, the row offers "show collapsed replies". */
  runLength: number;
  /** The comment has replies in the store, shown or collapsed. */
  hasReplies: boolean;
  /** Too deep for the tree read that brought it: its replies were never asked for (getIdsPastTreeLimit). */
  pastTreeLimit: boolean;
  isExpanded: boolean;
  /** Avatar click: select / unselect (hasMoreReplies). */
  onToggleSelected: (id: string, selected: boolean) => void;
  /** This comment's "show more replies" was just clicked: reads "loading... please wait". */
  isLoadingReplies: boolean;
  /** Another comment's replies are loading: no "show more replies" here meanwhile. */
  hideShowMoreReplies: boolean;
  onShowMoreReplies: (comment: CommentItem) => void;
  onShowCollapsedReplies: (id: string) => void;
  onToggleDepthReplies: (id: string) => void;
}

/** Subscribes to the store for this comment only, so toggling hasMoreReplies (or any comment field) only re-renders this row. */
const CommentRow = React.memo(function CommentRow({
  _for,
  commentsId,
  commentId,
  depth,
  runLength,
  hasReplies,
  pastTreeLimit,
  isExpanded,
  onToggleSelected,
  isLoadingReplies,
  hideShowMoreReplies,
  onShowMoreReplies,
  onShowCollapsedReplies,
  onToggleDepthReplies,
}: CommentRowProps) {
  const selector = React.useMemo(
    () => selectCommentById(_for, commentsId, commentId),
    [_for, commentsId, commentId]
  );
  const comment = useSelector(selector);
  /** The dialog that opens this comment's content in another app is open. */
  const [isOpeningContent, setIsOpeningContent] = React.useState(false);
  const payload = React.useMemo(
    () => (comment ? commentPayload(comment) : null),
    [comment?.body, comment?.contentType, comment?.imageurl]
  );
  if (!comment) return null;

  const isReply = depth > 0;
  // Replies in the store, but hidden: "show collapsed replies" (no fetch).
  const hasCollapsedReplies = runLength > 0 && !isExpanded;
  // Selected, with no reply in the store, and past the levels a tree read reaches, so a fetch may find some: "show more replies".
  const canFetchReplies = !!comment.hasMoreReplies && !hasReplies && pastTreeLimit && !hideShowMoreReplies;
  const bodyIsPayload = payload?.source === 'body';
  // Message comments only. A widgets payload has no image to show: its background says what it is.
  const imageurl = comment.imageurl ?? '';
  const slotImage = !isDeletedCommentBody(comment.body) && isValidDataUrl(imageurl) ? imageurl : null;
  const payloadKind = payload && commentPayloadKind(comment.contentType, payload.kind);
  const kindClass = payloadKind ? KIND_CLASS[payloadKind] : '';
  const canOpenContent = !!payload && hasCommentLink({ contentType: comment.contentType, commentId: comment.commentId, payload });
  const payloadText = payload && (canOpenContent ? (
    <>
      this message has{' '}
      <button
        type="button"
        className={styles['payloadLink']}
        title="Open in another app"
        aria-haspopup="dialog"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpeningContent(true);
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {payloadCountLabel(payload)}
      </button>
    </>
  ) : payloadSentence(payload));
  return (
    <li
      className={`${styles['commentItem']} ${isReply ? styles['replied'] : ''}`}
      style={
        { ['--depth' as string]: depth } as React.CSSProperties
      }
    >
      <div className={`${styles['commentRow']} ${kindClass}`}>
        <div
          className={styles['authorThumb']}
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelected(commentId, !comment.hasMoreReplies);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onToggleSelected(commentId, !comment.hasMoreReplies);
            }
          }}
          aria-label={`Select or unselect ${comment.authorName}'s comment (selected comments without replies offer to fetch them)`}
        >
          <img
            src={
              comment.avatarUrl ?? getAvatarForComment(comment.userRole)
            }
            alt=""
            // Selected: the avatar's background takes the comment's status color.
            style={comment.hasMoreReplies ? { backgroundColor: statusColor(comment.status) } : undefined}
          />
        </div>
        <div className={styles['rightContent']}>
          <h4
            {...(isExpanded && {
              role: 'button' as const,
              tabIndex: 0,
              'aria-expanded': true,
              'aria-label': `Collapse replies for ${comment.authorName}`,
            })}
            onClick={(e) => {
              if (isExpanded) {
                e.stopPropagation();
                onToggleDepthReplies(commentId);
              }
            }}
            onKeyDown={(e) => {
              if (isExpanded && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                e.stopPropagation();
                onToggleDepthReplies(commentId);
              }
            }}
          >
            <span
              className={isExpanded ? styles['authorNameCollapsible'] : undefined}
            >
              {comment.authorName}
            </span>
            <span className={styles['date']}>{comment.date}</span>
          </h4>
          <p
            className={styles['commentBody']}
            title={
              !bodyIsPayload && comment.body.length > COMMENT_BODY_DISPLAY_MAX_LEN
                ? comment.body
                : undefined
            }
          >
            {isDeletedCommentBody(comment.body) ? (
              <em>(comment deleted)</em>
            ) : bodyIsPayload ? (
              payloadText
            ) : (
              <LinkifiedText
                text={comment.body}
                maxLength={COMMENT_BODY_DISPLAY_MAX_LEN}
              />
            )}
          </p>
          {payload?.source === 'imageurl' && (
            <p className={styles['payloadSentence']}>{payloadText}</p>
          )}
        </div>
      </div>
      {/* Outside the clickable row, whose handlers would get the dialog's clicks and keys. */}
      {isOpeningContent && payload && canOpenContent && (
        <OpenContentDialog
          target={{
            contentType: comment.contentType,
            commentId: comment.commentId,
            title: comment.sticker,
            payload,
          }}
          onHide={() => setIsOpeningContent(false)}
        />
      )}
      {slotImage && (
        // At the bottom of the comment, so its replies hang off the image.
        <img
          src={slotImage}
          alt={`Attached by ${comment.authorName}`}
          className={styles['commentImage']}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = placeholder;
          }}
        />
      )}
      {(isLoadingReplies || canFetchReplies) && (
        <div style={{ marginLeft: 130 }}>
          <button
            type="button"
            onClick={() => onShowMoreReplies(comment)}
            disabled={isLoadingReplies}
            aria-busy={isLoadingReplies || undefined}
            className={styles['collapseButton']}
          >
            {isLoadingReplies ? 'loading... please wait' : 'show more replies'}
          </button>
        </div>
      )}
      {!isLoadingReplies && hasCollapsedReplies && (
        <div style={{ marginLeft: 130 }}>
          <button
            type="button"
            onClick={() => onShowCollapsedReplies(commentId)}
            className={styles['collapseButton']}
          >
            show collapsed replies
          </button>
        </div>
      )}
    </li>
  );
});

export default CommentRow;
