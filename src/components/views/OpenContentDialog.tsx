import React from 'react';
import { Button, Modal } from 'react-bootstrap';
import { buildCommentLink, type CommentLinkTarget } from '../../library/commentLink';
import { payloadCountLabel, type CommentPayload } from '../../library/commentPayload';

interface OpenContentDialogProps {
  target: CommentLinkTarget & { payload: CommentPayload };
  onHide: () => void;
}

/** Asked when the count in "this message has 2 tutorials" is clicked: open them in images or videos, in a new tab. */
const OpenContentDialog: React.FC<OpenContentDialogProps> = ({ target, onHide }) => {
  const link = (subdomain: 'images' | 'videos') => ({
    href: buildCommentLink(subdomain, target),
    target: '_blank',
    rel: 'noopener noreferrer',
    onClick: onHide,
  });
  return (
    <Modal show onHide={onHide} centered aria-labelledby="open-content-title">
      <Modal.Header closeButton>
        <Modal.Title id="open-content-title">Open {payloadCountLabel(target.payload)}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>Open in images or videos? It opens in a new tab.</p>
        <p className="mb-0">
          <strong>Warning:</strong> if this comment is not joined to a session, the new tab will show nothing.
        </p>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="primary" {...link('images')}>Images</Button>
        <Button variant="primary" {...link('videos')}>Videos</Button>
        <Button variant="secondary" onClick={onHide}>Cancel</Button>
      </Modal.Footer>
    </Modal>
  );
};

export default OpenContentDialog;
