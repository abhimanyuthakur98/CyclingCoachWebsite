"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import type { User, Plan, CoachingRequest } from "@/lib/types";
import { api, displayDate } from "@/lib/client";
import { PlanCard } from "./plans";
import { MessagePanel } from "./message-panel";
import { PlanEditor } from "./plan-editor";
import { useApp } from "./app-provider";
function RequestCard({
  request,
  admin,
  onChanged,
  onMessage,
}: {
  request: CoachingRequest;
  admin: boolean;
  onChanged: () => Promise<unknown>;
  onMessage: (id: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const { notify } = useApp();
  async function update(status: string) {
    setBusy(true);
    try {
      await api("request-status", { id: request.id, status });
      await onChanged();
      notify("Request updated.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="request">
      <span className="status">{request.status}</span>
      <h3>{request.plan_name}</h3>
      {admin && (
        <>
          <strong>{request.name}</strong>
          <p>{request.email}</p>
          <p>Goal: {request.goals || "Not shared yet"}</p>
        </>
      )}
      <p>Requested {displayDate(request.created)}</p>
      {admin ? (
        <>
          <label>
            Request status
            <select
              value={request.status}
              disabled={busy}
              onChange={(e) => void update(e.target.value)}
            >
              {["Pending", "Active", "Declined", "Completed"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button
            className="text-button"
            onClick={() => onMessage(request.user_id)}
          >
            Message rider
          </button>
        </>
      ) : (
        <p>Discuss your goals and next steps with Ashish.</p>
      )}
    </article>
  );
}
function Requests({
  user,
  onMessage,
}: {
  user: User;
  onMessage: (id: number) => void;
}) {
  const { data, error, isLoading, mutate } = useSWR<CoachingRequest[]>(
    ["requests", user.id],
    () => api("requests"),
  );
  const admin = user.role === "admin";
  const cards = (
    <>
      {isLoading ? (
        <p className="empty">Loading coaching requests…</p>
      ) : error ? (
        <p role="alert" className="form-error">
          Couldn’t load requests.{" "}
          <button className="text-button" onClick={() => void mutate()}>
            Try again
          </button>
        </p>
      ) : data?.length ? (
        data.map((r) => (
          <RequestCard
            key={r.id}
            request={r}
            admin={admin}
            onChanged={mutate}
            onMessage={onMessage}
          />
        ))
      ) : (
        <p className="empty">
          {admin
            ? "No requests yet. New rider requests will appear here."
            : "Your starting line is waiting. Explore the packages and choose your coaching."}
        </p>
      )}
    </>
  );
  return admin ? (
    <div className="admin-requests">{cards}</div>
  ) : (
    <div className="dash-grid">
      <div className="panel">
        <h3>Your coaching plans</h3>
        {cards}
        <Link className="button outline" href="/#plans">
          Explore plans
        </Link>
      </div>
      <MessagePanel user={user} />
    </div>
  );
}
function Plans() {
  const { data, error, mutate } = useSWR<Plan[]>("plans");
  const [edit, setEdit] = useState<Plan | true | null>(null);
  const { notify } = useApp();
  const router = useRouter();
  return (
    <>
      <div className="section-heading">
        <p>
          Edit packages, prices, and offers. Unpublish a plan to hide it from
          new riders.
        </p>
        <button className="button" onClick={() => setEdit(true)}>
          Create a plan
        </button>
      </div>
      {error ? (
        <p role="alert">
          Couldn’t load plans.{" "}
          <button className="text-button" onClick={() => void mutate()}>
            Try again
          </button>
        </p>
      ) : !data ? (
        <p>Loading plans…</p>
      ) : (
        <div className="plans-grid admin-plans">
          {data.map((p, i) => (
            <PlanCard key={p.id} plan={p} index={i} onEdit={setEdit} />
          ))}
        </div>
      )}
      {edit && (
        <PlanEditor
          plan={edit === true ? undefined : edit}
          onClose={() => setEdit(null)}
          onSaved={async () => {
            await mutate();
            router.refresh();
            notify("Coaching plan saved.");
          }}
        />
      )}
    </>
  );
}
function Riders({
  user,
  selected,
  onSelect,
}: {
  user: User;
  selected?: number;
  onSelect: (id: number) => void;
}) {
  const { data, error, mutate } = useSWR<User[]>("riders");
  const rider = data?.find((r) => r.id === selected) || data?.[0];
  if (error)
    return (
      <p role="alert">
        Couldn’t load riders.{" "}
        <button className="text-button" onClick={() => void mutate()}>
          Try again
        </button>
      </p>
    );
  if (!data) return <p>Loading riders…</p>;
  if (!rider)
    return (
      <p className="empty">
        Riders appear here after signing up, even before they select a plan.
      </p>
    );
  return (
    <>
      <div className="rider-list">
        {data.map((r) => (
          <button
            key={r.id}
            className={rider.id === r.id ? "active" : ""}
            aria-pressed={rider.id === r.id}
            onClick={() => onSelect(r.id)}
          >
            {r.name}
            <small>{r.email}</small>
          </button>
        ))}
      </div>
      <p className="muted">Goal: {rider.goals || "Not shared yet"}</p>
      <MessagePanel key={rider.id} user={user} riderId={rider.id} />
    </>
  );
}
export default function Dashboard({ user }: { user: User }) {
  const [tab, setTab] = useState("requests"),
    [selected, setSelected] = useState<number>();
  const admin = user.role === "admin";
  return (
    <section className="section" id="dashboard">
      <div className="dashboard-head">
        <div>
          <span className="eyebrow">
            {admin ? "COACH WORKSPACE" : "YOUR RIDER SPACE"}
          </span>
          <h1 className="dashboard-title">
            {admin
              ? "Welcome, Ashish."
              : "Welcome, " + user.name.split(" ")[0] + "."}
          </h1>
          <p>
            {admin
              ? "Your riders, your coaching, all in one place."
              : "One step closer to your next chapter on the bike."}
          </p>
        </div>
        <Link className="button outline" href="/">
          Explore the website
        </Link>
      </div>
      {admin && (
        <div className="tabs" role="group" aria-label="Workspace views">
          {[
            ["requests", "Plan requests"],
            ["plans", "Plans & offers"],
            ["riders", "Riders & messages"],
          ].map(([id, text]) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      {!admin || tab === "requests" ? (
        <Requests
          user={user}
          onMessage={(id) => {
            setSelected(id);
            setTab("riders");
          }}
        />
      ) : tab === "plans" ? (
        <Plans />
      ) : (
        <Riders user={user} selected={selected} onSelect={setSelected} />
      )}
    </section>
  );
}
