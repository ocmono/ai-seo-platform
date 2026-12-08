"use client";

import { Children, isValidElement, useState, type ReactNode } from "react";

function pageCount(total: number, size: number) {
  return Math.max(1, Math.ceil(total / size));
}

function Pager({ page, pages, total, size, label, onPage }: {
  page: number; pages: number; total: number; size: number; label: string; onPage: (page: number) => void;
}) {
  const start = (page - 1) * size + 1;
  const end = Math.min(page * size, total);
  const numbers = Array.from({ length: pages }, (_, index) => index + 1)
    .filter((number) => number === 1 || number === pages || Math.abs(number - page) <= 1);
  return <nav className="seo-pager" aria-label={label}>
    <span>Showing {start}–{end} of {total}</span>
    <div>
      <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</button>
      {numbers.map((number, index) => {
        const previous = numbers[index - 1];
        return <span key={number}>
          {previous && number - previous > 1 && <span aria-hidden="true">…</span>}
          <button type="button" data-current={number === page} aria-current={number === page ? "page" : undefined} onClick={() => onPage(number)}>{number}</button>
        </span>;
      })}
      <button type="button" disabled={page === pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  </nav>;
}

function usePage(total: number, size: number, focusIndex: number) {
  const pages = pageCount(total, size);
  const initial = focusIndex >= 0 ? Math.min(pages, Math.floor(focusIndex / size) + 1) : 1;
  const [page, setPage] = useState(initial);
  const current = Math.min(page, pages);
  return { current, pages, setPage, start: (current - 1) * size };
}

export function PagedList({ children, pageSize = 5, label, className, as: Tag = "div" }: {
  children: ReactNode; pageSize?: number; label: string; className?: string; as?: "div" | "ol";
}) {
  const items = Children.toArray(children);
  const { current, pages, setPage, start } = usePage(items.length, pageSize, -1);
  if (!items.length) return null;
  return <>
    <Tag className={className}>{items.slice(start, start + pageSize)}</Tag>
    {items.length > pageSize && <Pager page={current} pages={pages} total={items.length} size={pageSize} label={label} onPage={setPage} />}
  </>;
}

export function PagedTable({ children, columns, pageSize = 5, label, focusId, wrapClass = "seo-table-wrap" }: {
  children: ReactNode; columns: string[]; pageSize?: number; label: string; focusId?: string; wrapClass?: string;
}) {
  const rows = Children.toArray(children);
  const focusIndex = focusId ? rows.findIndex((row) => isValidElement<{ id?: string }>(row) && row.props.id === focusId) : -1;
  const { current, pages, setPage, start } = usePage(rows.length, pageSize, focusIndex);
  if (!rows.length) return null;
  return <div>
    <div className={wrapClass}><table>
      <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{rows.slice(start, start + pageSize)}</tbody>
    </table></div>
    {rows.length > pageSize && <Pager page={current} pages={pages} total={rows.length} size={pageSize} label={label} onPage={setPage} />}
  </div>;
}
