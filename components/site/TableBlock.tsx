// Shared table renderer for content tables (PageTable): styled with the
// site's data-table classes. Home page keeps its own richer copy; this one
// serves the tool and guide pages, whose tables carry settings facts.
import type { PageTable } from "@/lib/content";

export default function TableBlock({ table }: { table: PageTable }) {
  // Two-column setting tables (label + value) stack on narrow screens so no
  // cell wraps one word per line; wider tables keep their columns and scroll.
  const stackable = table.columns.length === 2 ? " stackable" : "";
  return (
    <div className={`data-table-wrap${stackable}`}>
      <table className="data-table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, ri) => (
            <tr key={row.recordKey ?? ri}>
              {row.cells.map((cell, ci) => (
                <td key={ci}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
