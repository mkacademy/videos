import React, { useRef, useMemo } from 'react';
import { useSelector, useDispatch, shallowEqual } from 'react-redux';
import type { AppDispatch, RootState } from '../store/types';
import {
  setCommentsSelected,
  toggleCommentsOpen,
  toggleSubmitHeading,
  selectCommentsFor,
  selectIsCommentsOpen,
  selectShouldShowSubmitHeading,
  type CommentsFor,
} from '../store/slices/commentsSlice';
import { clearComments, fetchCommentReplies, fetchRootComments } from '../store/thunks/comments';
import type { CommentItem } from '../types/comments';
import {
  getCommentDepth,
  buildDisplayItems as buildDisplayItemsUtil,
  getDescendantIds,
  getIdsPastTreeLimit,
} from '../library/commentsDisplay';
import { readParentOf } from '../library/commentsReadMode';

export interface UseCommentsReadOnlyParams {
  commentsId: number;
  headingCommentCount?: string;
  _for: CommentsFor;
}

const defaultHeadingCommentCount = (count: number) => `${count} comments`;

// Spacing between depth tiers when flattening nested replies.
// With MAX_DEPTH = 3, tier boundaries are at depths 3, 6, 9, 12, ...
const MAX_DEPTH = 3;

/** How long a clicked "show more replies" reads "loading... please wait". */
const SHOW_MORE_REPLIES_LOADING_MS = 2000;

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
  /** Comments whose replies are all hidden (heading's collapse icon or the author's name). */
  const [collapsedReplies, setCollapsedReplies] = React.useState<
    Set<CommentItem['id']>
  >(new Set());
  /** Comment whose "show more replies" was just clicked; the section's other ones hide meanwhile. */
  const [loadingRepliesId, setLoadingRepliesId] = React.useState<string | null>(null);
  const loadingRepliesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearLoadingReplies = React.useCallback(() => {
    if (loadingRepliesTimerRef.current) clearTimeout(loadingRepliesTimerRef.current);
    loadingRepliesTimerRef.current = null;
    setLoadingRepliesId(null);
  }, []);
  React.useEffect(() => clearLoadingReplies, [clearLoadingReplies]);

  /** Heading's x badge: drops every comment of this content from the store. */
  const handleClearComments = React.useCallback(() => {
    setExpandedMoreReplies(new Set());
    setCollapsedReplies(new Set());
    clearLoadingReplies();
    dispatch(clearComments(_for, commentsId));
  }, [dispatch, _for, commentsId, clearLoadingReplies]);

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
        MAX_DEPTH,
        collapsedReplies
      ),
    [comments, getDepth, expandedMoreReplies, collapsedReplies]
  );

  const readKeys = useSelector((state: RootState) => state.comments[_for]?.[commentsId]?.readKeys);
  /** Comments whose replies no tree read asked for (too deep): selected, they offer "show more replies". */
  const idsPastTreeLimit = React.useMemo(
    () => getIdsPastTreeLimit(comments, new Set((readKeys ?? []).map(readParentOf))),
    [comments, readKeys]
  );

  const onToggleSelected = React.useCallback(
    (id: string, selected: boolean) => {
      dispatch(setCommentsSelected({ _for, commentsId, ids: [id], selected }));
    },
    [dispatch, _for, commentsId]
  );

  /** "show collapsed replies": shows this comment's replies already in the store (no fetch). */
  const onShowCollapsedReplies = React.useCallback((id: string) => {
    setCollapsedReplies((prev) => new Set([...prev].filter((collapsedId) => collapsedId !== id)));
    setExpandedMoreReplies((prev) => new Set(prev).add(id));
  }, []);

  /** "show more replies" (comment past the tree limit, with no reply in the store): fetches them at once. It stays selected. */
  const onShowMoreReplies = React.useCallback(
    (comment: CommentItem) => {
      if (loadingRepliesTimerRef.current) return;
      setLoadingRepliesId(String(comment.id));
      loadingRepliesTimerRef.current = setTimeout(clearLoadingReplies, SHOW_MORE_REPLIES_LOADING_MS);
      onShowCollapsedReplies(String(comment.id));
      void dispatch(fetchCommentReplies(_for, commentsId, comment));
    },
    [dispatch, _for, commentsId, onShowCollapsedReplies, clearLoadingReplies]
  );

  /** Hides every reply under these comments. */
  const collapseReplies = React.useCallback(
    (ids: string[]) => {
      const hidden = getDescendantIds(comments, ids);
      const replied = new Set(comments.map((c) => String(c.parentId ?? '')));
      setExpandedMoreReplies((prev) => new Set([...prev].filter((id) => !ids.includes(id) && !hidden.has(id))));
      setCollapsedReplies((prev) => new Set([...prev, ...ids.filter((id) => replied.has(id))]));
    },
    [comments]
  );

  /** Author name of a comment whose replies were opened: collapses them. */
  const toggleDepthReplies = React.useCallback(
    (commentId: CommentItem['id']) => collapseReplies([String(commentId)]),
    [collapseReplies]
  );

  /** Highlighted comments with replies in the store. */
  const selectedWithReplies = React.useCallback((): string[] => {
    const replied = new Set(comments.map((c) => String(c.parentId ?? '')));
    return comments.filter((c) => c.hasMoreReplies).map((c) => String(c.id)).filter((id) => replied.has(id));
  }, [comments]);

  /** Heading's collapse icon: hides every reply under the highlighted comments. Returns how many had replies. */
  const handleCollapseReplies = React.useCallback((): number => {
    const ids = selectedWithReplies();
    if (ids.length > 0) collapseReplies(ids);
    return ids.length;
  }, [selectedWithReplies, collapseReplies]);

  /** Heading's uncollapse icon: shows every loaded reply under the highlighted comments, at any depth (no fetch). Returns how many had replies. */
  const handleUncollapseReplies = React.useCallback((): number => {
    const ids = selectedWithReplies();
    if (ids.length === 0) return 0;
    const opened = new Set([...ids, ...getDescendantIds(comments, ids)]);
    const replied = new Set(comments.map((c) => String(c.parentId ?? '')));
    setCollapsedReplies((prev) => new Set([...prev].filter((id) => !opened.has(id))));
    setExpandedMoreReplies((prev) => new Set([...prev, ...[...opened].filter((id) => replied.has(id))]));
    return ids.length;
  }, [selectedWithReplies, comments]);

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
    onShowCollapsedReplies,
    loadingRepliesId,
    idsPastTreeLimit,
    handleCollapseReplies,
    handleUncollapseReplies,
    toggleDepthReplies,
  };
};
