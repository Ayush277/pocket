import { CopyButton } from "./ui";

export function ReportTable({ head, rows, note }: { head: string[]; rows: (string | number)[][]; note?: string }) {
  return (
    <div className="space-y-3">
      {note && <p className="font-medium">{note}</p>}
      <div className="card max-h-[28rem] overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-muted">
            <tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.slice(0, 1000).map((r, i) => (
              <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className="max-w-xs break-words px-3 py-1.5 align-top">{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 1000 && <p className="text-sm text-muted-foreground">Showing 1000 of {rows.length} rows.</p>}
      <CopyButton text={[head, ...rows].map((r) => r.join("\t")).join("\n")} label="Copy table" />
    </div>
  );
}
