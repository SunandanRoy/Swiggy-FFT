import Link from 'next/link';
export function NeedMess() {
  return (
    <section className="card space-y-3">
      <h1 className="text-xl font-bold">Your mess menu comes first</h1>
      <p className="text-muted">The plan needs a menu with every dish accounted for.</p>
      <Link href="/mess" className="btn">Go to mess menu</Link>
    </section>
  );
}
