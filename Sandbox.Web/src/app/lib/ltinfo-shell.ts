/*
 * ltinfo-shell.ts: what the Lake Tahoe Info header and footer link to. Every LT Info site
 * shares one header (the photo band with the logo, the site's name, and a menu of the other
 * sites) and one footer; this is the Monitoring Dashboard's copy of both, as they stood on
 * monitoring.laketahoeinfo.org on Dec. 30, 2026. Labels are in house style ("and" for the
 * site's ampersand).
 */

export interface ShellLink {
  label: string;
  href: string;
}

/** The LT Info home page: where the logo goes, and the first item of the sites menu. */
export const LTINFO_HOME: ShellLink = { label: 'LT Info Home', href: 'https://laketahoeinfo.org' };

/** This site's name, as the header and the sites menu show it. */
export const SHELL_SITE_NAME = 'Monitoring Dashboard';

/** The other LT Info sites, in the menu's order. The Monitoring Dashboard sits among them. */
export const LTINFO_SITES: readonly ShellLink[] = [
  { label: 'Climate Resilience Dashboard', href: 'https://climate.laketahoeinfo.org/' },
  { label: 'EIP Project Tracker', href: 'https://eip.laketahoeinfo.org/' },
  { label: 'Lake Clarity Tracker', href: 'https://clarity.laketahoeinfo.org/' },
  { label: SHELL_SITE_NAME, href: '' },
  { label: 'Parcel Tracker', href: 'https://parcels.laketahoeinfo.org/' },
  { label: 'Threshold Dashboard', href: 'https://thresholds.laketahoeinfo.org/' },
  { label: 'Transportation Tracker', href: 'https://transportation.laketahoeinfo.org/' },
];

/** The platform pages that close the sites menu. */
export const LTINFO_PAGES: readonly ShellLink[] = [
  { label: 'Projects', href: 'https://laketahoeinfo.org/projects/all' },
  { label: 'Data Center', href: 'https://laketahoeinfo.org/data-center' },
  { label: 'News and Announcements', href: 'https://laketahoeinfo.org/News' },
];

/**
 * The links at the top right of the header. The live header also has Log In and Request
 * Support, which open a sign-in and a form the sandbox does not have, so they are left out.
 */
export const SHELL_UTILITY_LINKS: readonly ShellLink[] = [
  { label: 'Data Center', href: 'https://laketahoeinfo.org/data-center' },
];

/** The footer's links. */
export const SHELL_FOOTER = {
  live: { label: 'monitoring.laketahoeinfo.org', href: 'https://monitoring.laketahoeinfo.org/' },
  host: { label: 'Environmental Science Associates', href: 'https://esassoc.com/services/technology/' },
  projectFirma: { label: 'ProjectFirma', href: 'https://projectfirma.com' },
  gitHub: { label: 'GitHub', href: 'https://github.com/sitkatech/projectfirma' },
  contact: { label: 'trpa@trpa.gov', href: 'mailto:trpa@trpa.gov' },
  owner: { label: 'Tahoe Regional Planning Agency', href: 'https://trpa.gov' },
} as const;
