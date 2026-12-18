import { Buffer } from "buffer";
import { unwrapZipQuote } from "./EncodingManagerUtils";

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** Arrays and plain objects only (JSON-safe); primitives and null rejected. */
function isArrayOrPlainObject(v: unknown): boolean {
  return Array.isArray(v) || isPlainRecord(v);
}

function isNumberArray(v: unknown): boolean {
  return Array.isArray(v) && v.every((x) => typeof x === "number" && Number.isFinite(x));
}

/**
 * Every top-level key except `Trees` must map to an array or a plain object
 * (empty `[]` / `{}` allowed). `Trees` is validated separately.
 */
function zipPayloadTopLevelKeysAreContainers(
  obj: Record<string, unknown>,
): boolean {
  for (const [key, val] of Object.entries(obj)) {
    if (key === "Trees") continue;
    if (!isArrayOrPlainObject(val)) return false;
  }
  return true;
}

const TREE_NUMERIC_KEY = /^\d+$/;

/**
 * Non-empty `Trees` with a shape compatible with {@link TutorialTrees}, {@link CourseTrees}, or {@link QuizTrees}.
 * Empty `{}`, primitives, unknown keys, or empty nested objects are invalid.
 */
function isValidZipTrees(trees: unknown): boolean {
  if (!isPlainRecord(trees)) return false;
  if (Object.keys(trees).length === 0) return false;
  return isValidZipTreeNode(trees);
}

function isValidZipTreeNode(node: unknown): boolean {
  if (isNumberArray(node)) return true;
  if (!isPlainRecord(node)) return false;
  if (Object.keys(node).length === 0) return false;

  for (const [k, v] of Object.entries(node)) {
    if (k === "_barren" || k === "slideGroupItems" || k === "submissions") {
      if (!isNumberArray(v)) return false;
      continue;
    }
    if (k === "banners") {
      if (!isPlainRecord(v) || Object.keys(v).length === 0) return false;
      if (!isValidZipTreeNode(v)) return false;
      continue;
    }
    if (TREE_NUMERIC_KEY.test(k)) {
      if (!isValidZipTreeNode(v)) return false;
      continue;
    }
    return false;
  }
  return true;
}

/**
 * Classifies TutorialTrees vs CourseTrees vs QuizTrees from the **root** `Trees` object only.
 *
 * - Tutorial: each numeric id maps to a number[] (step ids per banner).
 * - Course: numeric id maps to a pennant/slide node (object, no `banners` / `submissions` keys).
 * - Quiz: numeric id maps to `{ banners?, submissions? }` wrapping course trees / submission ids.
 *
 * Barren-only trees `{ "_barren": [...] }` match both tutorial and course generators; this returns
 * `"tutorial"` for that rare case. Returns `null` when tutorial-style arrays are mixed with course-style objects.
 */
function zipTreesLikelyKind(
  trees: Record<string, unknown>,
): "tutorial" | "course" | "quiz" | null {
  let sawTutorial = false;
  let sawCourse = false;
  let sawQuiz = false;
  for (const [k, v] of Object.entries(trees)) {
    if (k === "_barren") continue;
    if (!TREE_NUMERIC_KEY.test(k)) return null;
    if (isNumberArray(v)) {
      sawTutorial = true;
      continue;
    }
    if (!isPlainRecord(v)) return null;
    if ("banners" in v || "submissions" in v) {
      sawQuiz = true;
      continue;
    }
    sawCourse = true;
  }
  if (sawQuiz) return "quiz";
  if (sawCourse && sawTutorial) return null;
  if (sawCourse) return "course";
  if (sawTutorial) return "tutorial";
  const topKeys = Object.keys(trees);
  if (topKeys.length > 0 && topKeys.every((k) => k === "_barren")) {
    return "tutorial";
  }
  return null;
}

/**
 * If `body` is valid base64 JSON with a `{ Trees }` zip payload,
 * returns the matching comment content kind from tree shape.
 * Otherwise returns `null` (caller should treat as plain `message`).
 */
export type ZipPayloadKind = "tutorial" | "course" | "quiz" | "widgets";

/** Widgets trees: formation → role → column → number[]; every level may be empty. */
function isValidWidgetsTrees(trees: unknown): boolean {
  if (!isPlainRecord(trees) || Object.keys(trees).length === 0) return false;
  return Object.entries(trees).every(([fk, roles]) =>
    TREE_NUMERIC_KEY.test(fk) && isPlainRecord(roles) &&
    Object.entries(roles).every(([rk, cols]) =>
      TREE_NUMERIC_KEY.test(rk) && isPlainRecord(cols) &&
      Object.entries(cols).every(([ck, comps]) => TREE_NUMERIC_KEY.test(ck) && isNumberArray(comps))));
}

export function tryInferZipPayloadCommentType(
  body: string,
): ZipPayloadKind | null {
  const payload = unwrapZipQuote(body);
  if (!payload) return null;

  let obj: unknown;
  try {
    obj = JSON.parse(Buffer.from(payload, "base64").toString());
  } catch {
    return null;
  }

  if (!isPlainRecord(obj) || !zipPayloadTopLevelKeysAreContainers(obj)) {
    return null;
  }
  if (Array.isArray(obj.Formations)) {
    return isNumberArray(obj.Formations) && isValidWidgetsTrees(obj.Trees) ? "widgets" : null;
  }
  if (!isValidZipTrees(obj.Trees)) {
    return null;
  }

  return zipTreesLikelyKind(obj.Trees as Record<string, unknown>);
}
