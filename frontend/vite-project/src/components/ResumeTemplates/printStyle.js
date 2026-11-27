// Page rules shared by the browser print export and the server-side PDF renderer, so both produce
// the same pages.
export const pageStyleFor = (pageSize) => `@page { size: ${pageSize === 'Letter' ? 'letter' : 'A4'}; margin: 13mm 0; } html, body { background: #fff !important; } body { margin: 0; }`;
