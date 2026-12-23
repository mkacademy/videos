import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../store/types';
import { setCommentsSelected, cycleCommentsReadMode, type CommentsFor } from '../store/slices/commentsSlice';
import { refreshSelectedBodies, rescanSkeletons } from '../store/thunks/comments';
import { effectiveCommentsReadMode } from '../library/commentsReadMode';
import type { CommentAuthorType, CommentItem } from '../types/comments';

export type CommentsRoutesMode = 'select' | 'unselect';

export interface CommentsRoutesDialogState {
  mode: CommentsRoutesMode;
  /** Comments per author route the dialog offers (present ones to select, selected ones to unselect). */
  counts: Partial<Record<CommentAuthorType, number>>;
}

const AUTHOR_TYPES: CommentAuthorType[] = ['b', 'm', 'u'];

const NO_SKELETONS_NOTICE =
  "No skeleton comments to fetch in this section. To refetch the selected comments' bodies, select them and use the refresh bubble with text lines.";
const NO_LOADED_REPLIES_NOTICE = 'The selected comments have no loaded replies';
const NOTICE_MS = 6000;

/**
 * Comments heading tools scoped to one section: the read mode icon, the two body refreshes and
 * select all / unselect all by author route (one route acts at once, several open CommentsRoutesDialog).
 */
export const useCommentsHeadingTools = (_for: CommentsFor, commentsId: number, comments: CommentItem[]) => {
  const dispatch = useDispatch<AppDispatch>();
  const readMode = useSelector((state: RootState) => effectiveCommentsReadMode(state, _for, commentsId));
  const isBodyFetchingAuto = useSelector((state: RootState) =>
    (state.comments[_for]?.[commentsId]?.bodyFetching?.auto ?? 0) > 0);
  const isBodyFetchingSelected = useSelector((state: RootState) =>
    (state.comments[_for]?.[commentsId]?.bodyFetching?.selected ?? 0) > 0);
  const [routesDialog, setRoutesDialog] = React.useState<CommentsRoutesDialogState | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const applyRoutes = (mode: CommentsRoutesMode, routes: CommentAuthorType[]) => {
    const selected = mode === 'select';
    const ids = comments
      .filter((c) => routes.includes(c.userRole) && !!c.hasMoreReplies !== selected)
      .map((c) => String(c.id));
    if (ids.length > 0) dispatch(setCommentsSelected({ _for, commentsId, ids, selected }));
    setRoutesDialog(null);
  };

  const openRoutes = (mode: CommentsRoutesMode) => {
    const counts: CommentsRoutesDialogState['counts'] = {};
    comments.forEach((c) => {
      if (mode === 'select' || c.hasMoreReplies) counts[c.userRole] = (counts[c.userRole] ?? 0) + 1;
    });
    const routes = AUTHOR_TYPES.filter((type) => counts[type]);
    if (routes.length === 1) applyRoutes(mode, routes);
    else if (routes.length > 1) setRoutesDialog({ mode, counts });
  };

  return {
    readMode,
    // Read mode of this section only; no refetch, the next fetches use it. Frozen while a heading icon loads.
    handleCycleReadMode: () => dispatch(cycleCommentsReadMode({ _for, commentsId, current: readMode })),
    handleRefreshBodies: () => dispatch(refreshSelectedBodies(_for, commentsId)),
    handleRescanSkeletons: () => {
      if (dispatch(rescanSkeletons(_for, commentsId)) === 0) setNotice(NO_SKELETONS_NOTICE);
    },
    isBodyFetchingAuto,
    isBodyFetchingSelected,
    notice,
    /** Collapse / uncollapse replies, when no selected comment has replies in the store. */
    showNoRepliesNotice: () => setNotice(NO_LOADED_REPLIES_NOTICE),
    routesDialog,
    closeRoutesDialog: () => setRoutesDialog(null),
    applyRoutes,
    handleSelectAll: () => openRoutes('select'),
    handleUnselectAll: () => openRoutes('unselect'),
  };
};
