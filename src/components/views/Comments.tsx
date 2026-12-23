import React from 'react';
import { Col, Row } from 'react-bootstrap';
import { useSelector } from 'react-redux';
import type { RootState } from '../../store/types';
import type { CommentsFor } from '../../store/slices/commentsSlice';
import type { CommentsReadMode } from '../../library/commentsReadMode';
import CommentRow from './CommentRow';
import * as styles from '../../styles/comments.module.css';
import { useCommentsReadOnly } from '../../Hooks/useCommentsReadOnly';
import { useCommentsHeadingTools } from '../../Hooks/useCommentsHeadingTools';
import CommentsRoutesDialog from './CommentsRoutesDialog';

const selectAllIcon = new URL('../../Images/selectall.png', import.meta.url).href;
const unselectAllIcon = new URL('../../Images/unselectall_blue.png', import.meta.url).href;
const collapseRepliesIcon = new URL('../../Images/commentsCollapseReplies.svg', import.meta.url).href;
const uncollapseRepliesIcon = new URL('../../Images/commentsUncollapseReplies.svg', import.meta.url).href;
const readModeIcons: Record<CommentsReadMode, { icon: string; label: string }> = {
  role: {
    icon: new URL('../../Images/commentsRoleGlasses.svg', import.meta.url).href,
    label: 'Comments read as your role: everything your role can see. Click to read only your own',
  },
  mine: {
    icon: new URL('../../Images/commentsReadingGlasses.svg', import.meta.url).href,
    label: 'Comments read as your account: only your own. Click to read them incognito',
  },
  incognito: {
    icon: new URL('../../Images/commentsIncognito.svg', import.meta.url).href,
    label: 'Comments read incognito: what signed-out readers see. Click to read them as your role',
  },
};
/** Read mode icon while a heading icon shows loading.gif. */
const READ_MODE_FROZEN_LABEL = 'Comments are still loading: wait to change how they are read';
const bodyRefreshIcon = new URL('../../Images/commentsBodyRefresh.svg', import.meta.url).href;
const skeletonRescanIcon = new URL('../../Images/commentsSkeletonRescan.svg', import.meta.url).href;
const loadingIcon = new URL('../../Images/loading.gif', import.meta.url).href;

/**
 * One icon button of the comments heading (keeps the heading's own click from toggling). `loading`
 * swaps the icon for loading.gif and ignores clicks; `disabled` only ignores clicks.
 */
const HeadingTool: React.FC<{ icon: string; label: string; onClick: () => void; loading?: boolean; disabled?: boolean }> = ({
  icon, label, onClick, loading = false, disabled = false,
}) => {
  const title = loading ? `${label} (loading…)` : label;
  return (
    <button
      type="button"
      className={styles['headingToolButton']}
      title={title}
      aria-label={title}
      aria-busy={loading || undefined}
      aria-disabled={loading || disabled || undefined}
      onClick={(e) => {
        e.stopPropagation();
        if (loading || disabled) return;
        onClick();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <img src={loading ? loadingIcon : icon} alt="" className={styles['headingToolIcon']} />
    </button>
  );
};

export type {
  CommentItem,
  CommentFormData,
  CommentAuthorType,
} from '../../types/comments';

export type CommentContentType = 'message' | 'tutorial' | 'course' | 'quiz';

/** Parse composite id to { userId, commentId } */
export function parseCommentId(id: string): { userId: string; commentId: string } {
  const [userId, commentId] = id.split(':');
  return { userId: userId ?? '', commentId: commentId ?? '' };
}

/** Build composite id from (userId, commentId) */
export function toCommentId(
  userId: string | number,
  commentId: string | number
): string {
  return `${userId}:${commentId}`;
}

export interface CommentsProps {
  commentsId: number;
  headingYourComment?: string;
  headingCommentCount?: string;
  _for: CommentsFor;
}

const defaultHeadingYourComment = 'show more comments';

const Comments: React.FC<CommentsProps> = ({
  commentsId,
  headingCommentCount,
  headingYourComment = defaultHeadingYourComment,
  _for,
}) => {
  const {
    isOpen,
    countLabel,
    headingLabel,
    displayItems,
    expandedMoreReplies,
    handleToggleComments,
    handleClearComments,
    comments,
    shouldShowSubmitHeading,
    handleToggleSubmitHeading,
    isSubmitHeadingLoading,
    onToggleSelected,
    onShowMoreReplies,
    onShowCollapsedReplies,
    loadingRepliesId,
    idsPastTreeLimit,
    handleCollapseReplies,
    handleUncollapseReplies,
    toggleDepthReplies,
  } = useCommentsReadOnly({
    commentsId,
    headingCommentCount,
    _for,
  });
  const {
    readMode,
    handleCycleReadMode,
    handleRefreshBodies,
    handleRescanSkeletons,
    isBodyFetchingAuto,
    isBodyFetchingSelected,
    routesDialog,
    closeRoutesDialog,
    applyRoutes,
    handleSelectAll,
    handleUnselectAll,
    notice,
    showNoRepliesNotice,
  } = useCommentsHeadingTools(_for, commentsId, comments);
  /** A heading icon shows loading.gif: the read mode stays as it is until it is done. */
  const isHeadingLoading = isBodyFetchingAuto || isBodyFetchingSelected;
  /** Selected (hasMoreReplies) comments of this section: refresh and unselect all show while any exist. */
  const hasSelectedComments = comments.some((comment) => comment.hasMoreReplies);
  /** Signed out: no read mode icon (every read is anonymous). */
  const authenticated = useSelector((state: RootState) => state.session.authenticated);

  return (
    <div className={styles['root']}>
      <Row>
        <Col lg={12}>
          <div className={styles['sidebarItem']}>
            <div
              className={styles['sidebarHeading']}
              role="button"
              tabIndex={0}
              onClick={handleToggleComments}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleToggleComments();
                }
              }}
              aria-label={
                isOpen
                  ? `Hide comments (${countLabel})`
                  : 'Click here to view comments'
              }
            >
              <h2>
                {headingLabel}
                {/* This section's read mode only; shown even with 0 comments. Signed in only. */}
                {isOpen && authenticated && (
                  <HeadingTool
                    icon={readModeIcons[readMode].icon}
                    label={isHeadingLoading ? READ_MODE_FROZEN_LABEL : readModeIcons[readMode].label}
                    onClick={handleCycleReadMode}
                    disabled={isHeadingLoading}
                  />
                )}
                {/* Always shown: fetch the bodies of this section's skeletons; spins for the auto body fetches too. */}
                {isOpen && (
                  <HeadingTool
                    icon={skeletonRescanIcon}
                    label="Rescan: fetch the bodies of this section's skeleton comments"
                    onClick={handleRescanSkeletons}
                    loading={isBodyFetchingAuto}
                  />
                )}
                {isOpen && comments.length > 0 && (
                  <button
                    type="button"
                    className={styles['clearCommentsBadge']}
                    title="Clear all comments for this content"
                    aria-label={`Clear all ${comments.length} comments for this content`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleClearComments();
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    ×
                  </button>
                )}
                {isOpen && hasSelectedComments && (
                  <HeadingTool icon={bodyRefreshIcon} label="Refresh the selected comments' bodies" onClick={handleRefreshBodies} loading={isBodyFetchingSelected} />
                )}
                {isOpen && comments.length > 0 && (
                  <HeadingTool icon={selectAllIcon} label="Select all comments" onClick={handleSelectAll} />
                )}
                {isOpen && hasSelectedComments && (
                  <HeadingTool icon={unselectAllIcon} label="Unselect all comments" onClick={handleUnselectAll} />
                )}
                {/* Signed out too: hide / show the loaded replies of the selected comments. */}
                {isOpen && hasSelectedComments && (
                  <>
                    <HeadingTool icon={collapseRepliesIcon} label="Collapse the replies of the selected comments" onClick={() => { if (handleCollapseReplies() === 0) showNoRepliesNotice(); }} />
                    <HeadingTool icon={uncollapseRepliesIcon} label="Uncollapse the replies of the selected comments (loaded ones, no fetch)" onClick={() => { if (handleUncollapseReplies() === 0) showNoRepliesNotice(); }} />
                  </>
                )}
              </h2>
            </div>
            {notice && <p role="status" className={styles['headingNotice']}>{notice}</p>}
            {isOpen && (
              <div className={styles['content']}>
                <ul className={styles['commentsList']}>
                  {displayItems.map((item) => {
                    if (item.type !== 'comment') return null;
                    const { comment, depth, hasReplies, showMore } = item;
                    const commentIdStr = String(comment.id);
                    const runLength = showMore?.comments.length ?? 0;
                    const isExpanded = expandedMoreReplies.has(commentIdStr);
                    return (
                      <CommentRow
                        key={commentIdStr}
                        _for={_for}
                        commentsId={commentsId}
                        commentId={commentIdStr}
                        depth={depth}
                        runLength={runLength}
                        hasReplies={hasReplies}
                        pastTreeLimit={idsPastTreeLimit.has(commentIdStr)}
                        isExpanded={isExpanded}
                        onToggleSelected={onToggleSelected}
                        isLoadingReplies={loadingRepliesId === commentIdStr}
                        hideShowMoreReplies={loadingRepliesId !== null && loadingRepliesId !== commentIdStr}
                        onShowMoreReplies={onShowMoreReplies}
                        onShowCollapsedReplies={onShowCollapsedReplies}
                        onToggleDepthReplies={toggleDepthReplies}
                      />
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </Col>
        <Col lg={12}>
          <div
            className={`${styles['sidebarItem']} ${styles['submitComment']}`}
          >
            {(shouldShowSubmitHeading || isSubmitHeadingLoading) && (
              <div
                className={styles['sidebarHeading']}
                role="button"
                tabIndex={0}
                onClick={handleToggleSubmitHeading}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleToggleSubmitHeading();
                  }
                }}
              >
                <h2>
                  {isSubmitHeadingLoading
                    ? 'loading.. please wait'
                    : headingYourComment}
                </h2>
              </div>
            )}
          </div>
        </Col>
      </Row>
      <CommentsRoutesDialog state={routesDialog} onHide={closeRoutesDialog} onConfirm={applyRoutes} />
    </div>
  );
};

export default Comments;
