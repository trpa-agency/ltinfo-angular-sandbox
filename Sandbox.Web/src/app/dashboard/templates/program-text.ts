// Program text arrives from LT Info as plain text, with a blank line between paragraphs.

/** The paragraphs of a description or approach. Null, empty, and whitespace-only text give none. */
export function paragraphs(text: string | null | undefined): string[] {
  return (text ?? '')
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

/**
 * The name of a part of a combined page, for a paragraph that is one line starting "## "
 * ("## Tahoe Draba"); null for ordinary text. A page that takes in other pages keeps each
 * one's text under its name, and the seed writes that name as such a line. LT Info's own text
 * has none, and its short lines (lists of standards, one to a line) stay paragraphs.
 */
export function partLabel(paragraph: string): string | null {
  const match = /^##[ \t]+(\S[^\n]*)$/.exec(paragraph);
  return match ? match[1].trim() : null;
}

/** One part of a combined page: its name, and its own description and monitoring approach. */
export interface StoryPart {
  name: string;
  description: string[];
  approach: string[];
}

/** A page's text, split into what is the page's own and what belongs to each named part. */
export interface Story {
  /** The description before the first part. */
  description: string[];
  /** The monitoring approach before the first part. */
  approach: string[];
  /** The parts, in the order the description names them, then any only the approach names. */
  parts: StoryPart[];
}

/** From this many parts, a page's parts start closed, so the page is a list of names to open. */
export const FOLD_PARTS_FROM = 4;

/**
 * Splits a description and an approach at their label lines and puts each part's two texts
 * together under its name, so a reader opens "Tahoe draba" once and finds what it is and how it
 * is monitored. Text with no label lines comes back whole, with no parts.
 */
export function splitStory(description: readonly string[], approach: readonly string[]): Story {
  const parts = new Map<string, StoryPart>();
  const split = (paragraphs: readonly string[], field: 'description' | 'approach'): string[] => {
    const own: string[] = [];
    let into = own;
    for (const paragraph of paragraphs) {
      const name = partLabel(paragraph);
      if (name === null) {
        into.push(paragraph);
        continue;
      }
      const key = name.toLowerCase();
      if (!parts.has(key)) parts.set(key, { name, description: [], approach: [] });
      into = parts.get(key)![field];
    }
    return own;
  };
  const ownDescription = split(description, 'description');
  const ownApproach = split(approach, 'approach');
  return { description: ownDescription, approach: ownApproach, parts: [...parts.values()] };
}

/** The longest first paragraph, in characters, that is shown as the lead in a header. */
export const LEAD_MAX_LENGTH = 320;

/**
 * The first paragraph when it can stand alone under the program name: a short statement
 * that ends a sentence. A question ("What are Harmful Algal Blooms?") or a line with no
 * closing period is a heading the author typed into the description; shown alone it would
 * leave the header asking something it does not answer, so it stays in the story.
 */
export function leadParagraph(description: readonly string[]): string | null {
  const first = description[0];
  if (!first || first.length > LEAD_MAX_LENGTH) return null;
  return /[.!]["'\u2019\u201d)]?$/.test(first) ? first : null;
}
