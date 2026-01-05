import Link from "next/link";

export default function MoleculesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen flex-col">
      <div className="shrink-0 border-b p-4">
        <Link
          className="inline-flex items-center gap-2 text-muted-foreground text-sm hover:text-foreground"
          href="/atoms"
        >
          <span>&larr;</span>
          <span>Back to Atoms</span>
        </Link>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
