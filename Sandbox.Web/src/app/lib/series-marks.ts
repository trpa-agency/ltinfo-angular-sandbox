/*
 * series-marks.ts: the point shapes of vega-spec.ts as SVG paths, in a 12 by 12 box centered on
 * 0,0, so a tooltip row and a page legend item show the same shape as the line they name.
 */

import { POINT_SHAPES } from './vega-spec';

export const SHAPE_PATHS: Record<string, string> = {
  circle: 'M-5,0a5,5 0 1,0 10,0a5,5 0 1,0 -10,0',
  square: 'M-4.5,-4.5h9v9h-9z',
  'triangle-up': 'M0,-5.2L5.4,4.2H-5.4z',
  diamond: 'M0,-5.8L5.8,0L0,5.8L-5.8,0z',
  'triangle-down': 'M0,5.2L5.4,-4.2H-5.4z',
};

/** The path of the shape series i is drawn with (its place on the page legend, or in its chart). */
export const shapePathAt = (i: number): string => SHAPE_PATHS[POINT_SHAPES[i % POINT_SHAPES.length]];
