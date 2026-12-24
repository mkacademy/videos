import React from 'react';
import { Button, Modal } from 'react-bootstrap';
import { buildCommentLink, buildCommentSearchLink, commentPayloadKind, type CommentLinkTarget } from '../../library/commentLink';
import { payloadCountLabel, type CommentPayload } from '../../library/commentPayload';

interface OpenContentDialogProps {
  target: CommentLinkTarget & { payload: CommentPayload };
  onHide: () => void;
}

/** Asked when the count in "this message has 2 tutorials" is clicked: open them in another app, in a new tab. */
const OpenContentDialog: React.FC<OpenContentDialogProps> = ({ target, onHide }) => {
  const newTab = (href: string) => ({ href, target: '_blank', rel: 'noopener noreferrer', onClick: onHide });
  // Images and videos have no widgets page.
  const isWidgets = commentPayloadKind(target.contentType, target.payload.kind) === 'widgets';
  const link = (subdomain: 'images' | 'videos') => newTab(buildCommentLink(subdomain, target));
  const archive = buildCommentSearchLink('archive', target);
  const studio = buildCommentSearchLink('studio', target);
  return (
    <Modal show onHide={onHide} centered aria-labelledby="open-content-title">
      <Modal.Header closeButton>
        <Modal.Title id="open-content-title">Open {payloadCountLabel(target.payload)}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>Where do you want to open it? It opens in a new tab.</p>
        {!(archive && studio) && (
          <p>Archive and Studio: edit and update this comment in studio to make it searchable.</p>
        )}
        <p className="mb-0">
          <strong>Warning:</strong> the new tab shows nothing if this comment is not joined to a session, or if
          signed-out visitors can&apos;t see it.
        </p>
      </Modal.Body>
      <Modal.Footer>
        {!isWidgets && (
          <>
            <Button variant="primary" {...link('images')}>Images</Button>
            <Button variant="primary" {...link('videos')}>Videos</Button>
          </>
        )}
        <Button variant="primary" {...(archive ? newTab(archive) : { disabled: true })}>Archive</Button>
        <Button variant="primary" {...(studio ? newTab(studio) : { disabled: true })}>Studio</Button>
        <Button variant="secondary" onClick={onHide}>Cancel</Button>
      </Modal.Footer>
    </Modal>
  );
};

export default OpenContentDialog;
