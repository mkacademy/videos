import { Buffer } from 'buffer';
import { unwrapZipQuote } from './EncodingManagerUtils';
import { tryInferZipPayloadCommentType, type ZipPayloadKind } from './EncodingVerifierUtils';

/** The zip payload a comment carries. */
export interface CommentPayload {
  kind: ZipPayloadKind;
  /** Tutorials / courses / quizzes / formations in it. */
  count: number;
  /** Their ids. */
  rootIds: number[];
  /** Where it sits: a message's image slot, or the comment's text. */
  source: 'imageurl' | 'body';
  /** The payload as stored there. */
  value: string;
}

const PAYLOAD_NOUNS: Record<ZipPayloadKind, [one: string, many: string]> = {
  widgets: ['widget', 'widgets'],
  course: ['course', 'courses'],
  tutorial: ['tutorial', 'tutorials'],
  quiz: ['quiz', 'quizzes'],
};

/** "1 quiz", "3 tutorials". */
export const payloadCountLabel = ({ kind, count }: Pick<CommentPayload, 'kind' | 'count'>): string =>
  `${count} ${PAYLOAD_NOUNS[kind][count === 1 ? 0 : 1]}`;

/** Roots of a zip payload: the keyed trees plus the barren ones. */
const readRootIds = (value: string): number[] => {
  try {
    const { Trees = {} } = JSON.parse(Buffer.from(unwrapZipQuote(value), 'base64').toString()) as {
      Trees?: Record<string, unknown>;
    };
    const { _barren, ...keyed } = Trees;
    return [...Object.keys(keyed).map(Number), ...(Array.isArray(_barren) ? _barren as number[] : [])];
  } catch {
    return [];
  }
};

/** `contentType`: what the comment is saved as, which settles the kind of an old zip of childless items. */
type PayloadSource = { body?: string | null; imageurl?: string | null; contentType?: string };

/** The complete zip payload of a comment: its image slot first, then its text. Null without one. */
export const commentPayload = ({ body, imageurl, contentType }: PayloadSource): CommentPayload | null => {
  for (const [source, value] of [['imageurl', imageurl], ['body', body]] as const) {
    if (!value) continue;
    const kind = tryInferZipPayloadCommentType(value, contentType);
    if (!kind) continue;
    const rootIds = readRootIds(value);
    return { kind, count: rootIds.length, rootIds, source, value };
  }
  return null;
};

/** What a row shows for a payload, instead of its base64. */
export const payloadSentence = (payload: Pick<CommentPayload, 'kind' | 'count'>): string =>
  `this message has ${payloadCountLabel(payload)}`;

/** A comment's text for tables and lines: its body, or the payload sentence when the body is a payload. */
export const commentDisplayBody = (body: string, contentType?: string): string => {
  const payload = commentPayload({ body, contentType });
  return payload ? payloadSentence(payload) : body;
};
