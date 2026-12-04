export function Stats({ data }: { data: Record<string, string | number> }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Object.entries(data).map(([k, v]) => (
        <div key={k} className="card p-3">
          <dt className="text-xs uppercase text-muted-foreground">{k}</dt>
          <dd className="break-all text-xl font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
