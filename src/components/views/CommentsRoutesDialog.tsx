import React from 'react';
import { Button, Form, Modal } from 'react-bootstrap';
import type { CommentAuthorType } from '../../types/comments';
import type { CommentsRoutesDialogState } from '../../Hooks/useCommentsHeadingTools';

interface CommentsRoutesDialogProps {
  state: CommentsRoutesDialogState | null;
  onHide: () => void;
  onConfirm: (mode: CommentsRoutesDialogState['mode'], routes: CommentAuthorType[]) => void;
}

const ORDER: CommentAuthorType[] = ['b', 'm', 'u'];

const COMMENT_AUTHOR_LABELS: Record<CommentAuthorType, string> = {
  b: 'Bosses comments',
  m: 'Minions comments',
  u: 'Underbosses comments',
};

/** Select all / unselect all when more than one author route is present / has selections. */
const CommentsRoutesDialog: React.FC<CommentsRoutesDialogProps> = ({ state, onHide, onConfirm }) => {
  const routes = state ? ORDER.filter((type) => (state.counts[type] ?? 0) > 0) : [];
  const [picked, setPicked] = React.useState<Set<CommentAuthorType>>(new Set());
  React.useEffect(() => setPicked(new Set(routes)), [state]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!state) return null;
  const isSelect = state.mode === 'select';
  const toggle = (type: CommentAuthorType) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(type)) next.delete(type);
    else next.add(type);
    return next;
  });
  return (
    <Modal show onHide={onHide} centered aria-labelledby="comments-routes-title">
      <Modal.Header closeButton>
        <Modal.Title id="comments-routes-title">{isSelect ? 'Select all' : 'Unselect all'}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>{isSelect ? 'Which comments should be selected?' : 'Which selected comments should be unselected?'}</p>
        {routes.map((type) => (
          <Form.Check
            key={type}
            id={`comments-route-${type}`}
            type="checkbox"
            checked={picked.has(type)}
            onChange={() => toggle(type)}
            label={`${COMMENT_AUTHOR_LABELS[type]} (${state.counts[type]})`}
          />
        ))}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>Cancel</Button>
        <Button
          variant="primary"
          disabled={picked.size === 0}
          onClick={() => onConfirm(state.mode, routes.filter((type) => picked.has(type)))}
        >
          {isSelect ? 'Select' : 'Unselect'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default CommentsRoutesDialog;
