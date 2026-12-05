// The event the page sheet's worker file sends its own element where a page runs it as a classic script
// (./sheet-worker.ts): its detail is the page sheet, `{ pageSheet(layer) }`. A module of its own, so that a page's
// script can name it without importing the worker or its data.
export const PAGE_SHEETS_EVENT = 'tanrei-page-sheets';
