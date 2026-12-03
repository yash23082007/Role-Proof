import Link from "next/link";

export default function EmptyState({
  title = "Your review workspace is ready",
  message = "Start with a public listing or paste the opportunity details you received.",
}: {
  title?: string;
  message?: string;
}) {
  return (
    <section className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        ✳
      </div>
      <h2>{title}</h2>
      <p>{message}</p>
      <Link className="button button-primary" href="/checks/new">
        Create a check <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
