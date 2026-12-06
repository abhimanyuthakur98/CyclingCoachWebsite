"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="section">
      <h2>Let’s try that again.</h2>
      <p>We couldn’t load this page. Your saved data is still safe.</p>
      <button className="button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
