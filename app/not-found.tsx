import Link from "next/link";
export default function NotFound() {
  return (
    <section className="section">
      <h1>This road ends here.</h1>
      <p>We couldn’t find that page.</p>
      <Link className="button" href="/">
        Back to the start
      </Link>
    </section>
  );
}
