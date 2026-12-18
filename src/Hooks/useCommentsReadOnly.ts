import React, { useRef, useMemo } from 'react';
import { useSelector, useDispatch, shallowEqual } from 'react-redux';
import type { AppDispatch } from '../store/types';
import {
  setCommentsSelected,
  toggleCommentsOpen,
  toggleSubmitHeading,
  clearContentComments,
  selectCommentsFor,
  selectIsCommentsOpen,
  selectShouldShowSubmitHeading,
  type CommentsFor,
} from '../store/slices/commentsSlice';
import { fetchCommentReplies, fetchRootComments } from '../store/thunks/comments';
import type { CommentItem } from '../types/comments';
import {
  getCommentDepth,
  buildDisplayItems as buildDisplayItemsUtil,
} from '../library/commentsDisplay';

export interface UseCommentsReadOnlyParams {
  commentsId: number;
  headingCommentCount?: string;
  _for: CommentsFor;
}

const defaultHeadingCommentCount = (count: number) => `${count} comments`;

// Spacing between depth tiers when flattening nested replies.
// With MAX_DEPTH = 3, tier boundaries are at depths 3, 6, 9, 12, ...
const MAX_DEPTH = 3;

export const useCommentsReadOnly = ({
  commentsId,
  headingCommentCount,
  _for,
}: UseCommentsReadOnlyParams) => {
  const dispatch = useDispatch<AppDispatch>();
  const commentsSelector = useMemo(
    () => selectCommentsFor(_for, commentsId),
    [_for, commentsId]
  );
  const comments = useSelector(commentsSelector, shallowEqual);

  const isOpenSelector = useMemo(
    () => selectIsCommentsOpen(_for, commentsId),
    [_for, commentsId]
  );

  const isOpen: boolean | undefined = useSelector(isOpenSelector);

  const shouldShowSubmitHeadingSelector = useMemo(
    () => selectShouldShowSubmitHeading(_for, commentsId),
    [_for, commentsId]
  );
  const shouldShowSubmitHeading = useSelector(shouldShowSubmitHeadingSelector);

  const [isSubmitHeadingLoading, setIsSubmitHeadingLoading] =
    React.useState(false);
  const submitHeadingLoadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const clearSubmitHeadingLoadingTimer = React.useCallback(() => {
    if (submitHeadingLoadingTimerRef.current) {
      clearTimeout(submitHeadingLoadingTimerRef.current);
      submitHeadingLoadingTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => clearSubmitHeadingLoadingTimer, [
    clearSubmitHeadingLoadingTimer,
  ]);

  const countLabel =
    headingCommentCount ?? defaultHeadingCommentCount(comments.length);
  const headingLabel = isOpen ? countLabel : 'click here to view comments';

  const handleToggleComments = React.useCallback(() => {
    dispatch(toggleCommentsOpen({ _for, commentsId }));
    if (isOpen === undefined) void dispatch(fetchRootComments(_for, commentsId));
  }, [_for, commentsId, isOpen, dispatch]);

  const handleToggleSubmitHeading = React.useCallback(() => {
    // When the user clicks to hide the submit heading, the store may quickly
    // switch it back to `true` once async data arrives. To prevent flicker,
    // keep it visible for 2 seconds and show a loading placeholder.
    if (shouldShowSubmitHeading) {
      clearSubmitHeadingLoadingTimer();
      setIsSubmitHeadingLoading(true);
      submitHeadingLoadingTimerRef.current = setTimeout(() => {
        setIsSubmitHeadingLoading(false);
        submitHeadingLoadingTimerRef.current = null;
      }, 2000);
      void dispatch(fetchRootComments(_for, commentsId));
    } else {
      // If it's currently hidden, allow the toggle to take effect immediately.
      clearSubmitHeadingLoadingTimer();
      setIsSubmitHeadingLoading(false);
    }

    dispatch(toggleSubmitHeading({ _for, commentsId }));
  }, [
    dispatch,
    _for,
    commentsId,
    shouldShowSubmitHeading,
    clearSubmitHeadingLoadingTimer,
  ]);

  const [expandedMoreReplies, setExpandedMoreReplies] = React.useState<
    Set<CommentItem['id']>
  >(new Set());

  /** Heading's x badge: drops every comment of this content from the store. */
  const handleClearComments = React.useCallback(() => {
    setExpandedMoreReplies(new Set());
    dispatch(clearContentComments({ _for, commentsId }));
  }, [dispatch, _for, commentsId]);

  const byId = React.useMemo(
    () =>
      new Map<CommentItem['id'], CommentItem>(
        comments.map((c) => [String(c.id), c])
      ),
    [comments]
  );
  const getDepth = React.useCallback(
    (c: CommentItem) => getCommentDepth(c, byId),
    [byId]
  );

  const displayItems = React.useMemo(
    () =>
      buildDisplayItemsUtil(
        comments,
        getDepth,
        expandedMoreReplies,
        MAX_DEPTH
      ),
    [comments, getDepth, expandedMoreReplies]
  );

  const onToggleSelected = React.useCallback(
    (id: string, selected: boolean) => {
      dispatch(setCommentsSelected({ _for, commentsId, ids: [id], selected }));
    },
    [dispatch, _for, commentsId]
  );

  /** Expands the comment's replies, fetching them when none are loaded yet. It stays selected. */
  const onShowMoreReplies = React.useCallback(
    (comment: CommentItem, runWasEmpty: boolean) => {
      setExpandedMoreReplies((prev) => new Set(prev).add(String(comment.id)));
      if (runWasEmpty) void dispatch(fetchCommentReplies(_for, commentsId, comment));
    },
    [dispatch, _for, commentsId]
  );

  const toggleDepthReplies = React.useCallback(
    (commentId: CommentItem['id']) => {
      const targetIdStr = String(commentId);
      setExpandedMoreReplies((prev) => {
        const next = new Set(prev);
        const isCurrentlyExpanded = next.has(targetIdStr);

        if (!isCurrentlyExpanded) {
          // Expanding only this depth tier.
          next.add(targetIdStr);
          return next;
        }

        // Collapsing: remove this boundary and all descendant tier-boundary
        // comments under it so everything below this depth is hidden.
        next.delete(targetIdStr);

        const target = byId.get(targetIdStr);
        if (!target) return next;

        const targetDepth = getDepth(target);

        for (const c of comments) {
          const cidStr = String(c.id);
          if (!next.has(cidStr)) continue;

          const depth = getDepth(c);
          // Only consider deeper tier-boundary comments.
          if (!(depth > targetDepth && depth > 0 && depth % MAX_DEPTH === 0)) {
            continue;
          }

          // Check if this comment is a descendant of the target boundary.
          let parentId =
            c.parentId != null ? String(c.parentId) : null;
          let isDescendant = false;
          while (parentId != null) {
            if (parentId === targetIdStr) {
              isDescendant = true;
              break;
            }
            const parent = byId.get(parentId);
            parentId =
              parent && parent.parentId != null
                ? String(parent.parentId)
                : null;
          }

          if (isDescendant) {
            next.delete(cidStr);
          }
        }

        return next;
      });
    },
    [byId, comments, getDepth]
  );

  return {
    isOpen,
    countLabel,
    headingLabel,
    shouldShowSubmitHeading,
    isSubmitHeadingLoading,
    comments,
    displayItems,
    expandedMoreReplies,
    handleToggleComments,
    handleClearComments,
    handleToggleSubmitHeading,
    onToggleSelected,
    onShowMoreReplies,
    toggleDepthReplies,
  };
};
