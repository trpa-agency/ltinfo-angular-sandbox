/*
 * embeds.ts: a page hosted somewhere else, shown in a frame on a program page.
 *
 * This is how LT Info's Dashboard card works: the program page frames a page TRPA hosts on
 * GitHub Pages. Use it for an interactive tool that already exists and has its own data job,
 * so there is one copy to maintain. A chart or map the sandbox can draw itself belongs in
 * `measures` or `mapLayer` instead.
 */

/** One framed page, set under `embeds` in a program's DashboardConfig. */
export interface EmbedConfig {
  /** The card title, and the frame's name for assistive technology. */
  title: string;
  /** What the framed page shows, in a sentence or two. */
  sub?: string;
  /** The address framed. Only https pages on EMBED_HOSTS are framed; any other shows the link alone. */
  url: string;
  /** The address the "open" link goes to, when it differs from the one framed (the full tool, say). */
  openUrl?: string;
  /** Frame height in CSS pixels. Default 640. */
  height?: number;
  /** The widest the frame is drawn, in CSS pixels, for a portrait view. Default: the card's width. */
  maxWidth?: number;
  /** Cautions for the reader, shown beside the frame. */
  notes?: string[];
  /** Where the framed page's data comes from, for the source line. */
  sourceLabel?: string;
  sourceHref?: string;
}

/**
 * The hosts a program page may frame. A frame runs another site's script inside the page, so
 * this is a short list of hosts TRPA publishes to, and adding one is a decision.
 */
export const EMBED_HOSTS: readonly string[] = ['trpa-agency.github.io'];

/** Default frame height in CSS pixels. */
export const EMBED_HEIGHT = 640;

/** The address to frame, or null when it is not an https page on one of EMBED_HOSTS. */
export function embedAddress(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && EMBED_HOSTS.includes(parsed.hostname) ? parsed.href : null;
  } catch {
    return null;
  }
}

/** The address for the "open" link: openUrl, else the framed address; null unless it is http or https. */
export function embedLink(embed: EmbedConfig): string | null {
  try {
    const parsed = new URL(embed.openUrl || embed.url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}
