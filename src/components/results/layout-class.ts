/*
 * The boxes the results page and its skeleton share, so the swap between them moves nothing.
 * jsdom computes no layout: a size changed here is a check in a real browser.
 */
export const RESULTS_PAGE = 'max-w-7xl mx-auto pt-3.5 lg:pt-6 pb-6 mb-12';
export const RESULTS_COLUMNS = 'lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-9';
export const RESULTS_SIDEBAR = 'hidden lg:block';
/** The rail's place: from `lg` the sidebar has the lists. */
export const RESULTS_RAIL = 'lg:hidden';
/** A rail item and its name: the skeleton lays the same names out to be exactly as high. */
export const RAIL_ITEM =
  'flex w-[78px] flex-none flex-col items-center text-center text-xs leading-[1.25]';
export const RAIL_NAME = 'line-clamp-3 max-w-full text-balance break-words';
/** The row of ready-made lists. It runs to the screen's edges, so a cut-off button shows it scrolls. */
export const READY_MADE_ROW =
  'no-scrollbar -mx-4 mt-2 -mb-1.5 flex gap-2 overflow-x-auto scroll-px-4 px-4 py-1.5 lg:hidden';
/** The heading and the action row: stacked on phones, one row from `lg`. */
export const RESULTS_TOP =
  'flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between lg:gap-5';
export const RESULTS_SEARCH = 'mt-1.5 -mx-4 px-4 pt-2.5 pb-3 lg:mx-0 lg:px-0';
/** The list card. One class list for every state, so a state change never moves the box. */
export const LIST_CARD =
  'relative flex-grow bg-card rounded-4xl border border-border shadow-sm overflow-hidden flex flex-col max-h-[65dvh] md:max-h-[90dvh]';
/** Rows drawn while an answer is pending — about one phone screen of the real list. */
export const LOADING_ROWS = 6;
/** Search field and sort button. */
export const RESULTS_FIELD_HEIGHT = 'h-12 sm:h-12';
