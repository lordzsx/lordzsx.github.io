// The server hands out at most this many rows for one request, however many
// match, and says nothing about the rest.
export const PAGE_ROWS = 1000;

/** Read every matching row, page after page. `readPage(from, to)` is inclusive. */
export async function readAllRows(readPage, pageRows = PAGE_ROWS) {
  const rows = [];
  const seen = new Set();
  for (;;) {
    const from = rows.length;
    const page = (await readPage(from, from + pageRows - 1)) || [];
    // A row added while paging shifts the others by one: count it once.
    let fresh = 0;
    for (const row of page) {
      if (row?.id != null && seen.has(row.id)) continue;
      if (row?.id != null) seen.add(row.id);
      rows.push(row);
      fresh += 1;
    }
    if (page.length < pageRows || !fresh) return rows;
  }
}
