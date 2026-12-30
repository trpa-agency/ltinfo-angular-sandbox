import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Headline, SAVED_HEADLINES_FILE, SavedHeadlines, savedHeadline } from '../../lib/headline';
import type { Measure } from '../../lib/measures';

/**
 * The headline figures saved by scripts/save-headlines.mjs (public/data/headlines.json), read
 * once for the app. The home page and the program header show a saved figure at once and
 * replace it when the live one arrives, so the first number on a page does not wait on the
 * map service. Without the file nothing is saved, and the pages wait as they did.
 */
@Injectable({ providedIn: 'root' })
export class SavedHeadlinesStore {
  private readonly http = inject(HttpClient);
  private readonly file = signal<SavedHeadlines | null>(null);
  private request: Promise<SavedHeadlines | null> | null = null;

  constructor() {
    void this.ready();
  }

  /** The file once it has been read, or null when it could not be. Asked for once. */
  ready(): Promise<SavedHeadlines | null> {
    this.request ??= firstValueFrom(this.http.get<SavedHeadlines>(SAVED_HEADLINES_FILE))
      .then((file) => {
        this.file.set(file);
        return file;
      })
      // The browser has logged the request. The pages show the live figures alone.
      .catch(() => null);
    return this.request;
  }

  /** The day the figures were saved, as YYYY-MM-DD, or '' before the file is read. */
  savedOn(): string {
    return this.file()?.savedOn ?? '';
  }

  /** The saved headline of a program's measure as it stands, or null. Read inside a computed. */
  of(programId: number, measure: Measure | null): Headline | null {
    return savedHeadline(this.file(), programId, measure);
  }
}
