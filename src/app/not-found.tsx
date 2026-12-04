import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="text-7xl font-semibold">404</p>
      <p className="mt-2 text-muted-foreground">This page does not exist.</p>
      <Link href="/" className="btn btn-primary mt-6">Go home</Link>
    </div>
  );
}
