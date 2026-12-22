import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-muted">This case or page doesn&apos;t exist, or the link is wrong.</p>
      <Link href="/home" className="link mt-6 inline-block">
        Go to the home page
      </Link>
    </main>
  );
}
