"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Plan } from "@/lib/types";
import { useApp } from "./app-provider";
export function JourneyButton({
  children,
  className = "button",
}: {
  children: ReactNode;
  className?: string;
}) {
  const { accountsAvailable, user, openAuth } = useApp();
  const router = useRouter();
  if (!accountsAvailable)
    return (
      <a className={className} href="#plans">
        Compare plans
      </a>
    );
  return (
    <button
      className={className}
      onClick={() => (user ? router.push("/dashboard") : openAuth())}
    >
      {children}
    </button>
  );
}
export function PlanCard({
  plan,
  index = 0,
  onEdit,
}: {
  plan: Plan;
  index?: number;
  onEdit?: (plan: Plan) => void;
}) {
  const { accountsAvailable, choosePlan, notify } = useApp();
  const [busy, setBusy] = useState(false);
  async function select() {
    if (onEdit) {
      onEdit(plan);
      return;
    }
    setBusy(true);
    try {
      await choosePlan(plan.id);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={"plan-card " + (index === 1 ? "featured" : "")}>
      <span className="tag">
        {plan.offer || "Personal coaching"}
        {!plan.active ? " · Unpublished" : ""}
      </span>
      <h3>{plan.name}</h3>
      <p>{plan.description}</p>
      <div className="price">
        ₹{plan.price.toLocaleString("en-IN")}
        <small> / {plan.period}</small>
      </div>
      <ul>
        {plan.features.map((f, i) => (
          <li key={i}>{f}</li>
        ))}
      </ul>
      {!accountsAvailable && !onEdit ? (
        <a
          className={"button " + (index === 1 ? "white" : "outline")}
          href="#faq"
        >
          How coaching works
        </a>
      ) : (
        <button
          className={"button " + (index === 1 ? "white" : "outline")}
          disabled={busy}
          onClick={select}
        >
          {busy
            ? "Sending request…"
            : onEdit
              ? "Edit package"
              : "Choose " + plan.name}
        </button>
      )}
    </article>
  );
}
export function PlanGrid({ plans }: { plans: Plan[] }) {
  return (
    <div className="plans-grid">
      {plans.length ? (
        plans.map((p, i) => <PlanCard key={p.id} plan={p} index={i} />)
      ) : (
        <p>
          New coaching packages are on their way. Create an account to connect
          with Ashish.
        </p>
      )}
    </div>
  );
}
