"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import useSWR from "swr";
import { api, displayDate } from "@/lib/client";
import type { Message, User } from "@/lib/types";
import { useApp } from "./app-provider";
export function MessagePanel({
  user,
  riderId,
}: {
  user: User;
  riderId?: number;
}) {
  const route =
    "messages" + (user.role === "admin" ? "?userId=" + riderId : "");
  const {
    data: latest,
    error,
    mutate,
    isLoading,
  } = useSWR<Message[]>([route, user.id], () => api(route), {
    refreshInterval: 15000,
  });
  const [older, setOlder] = useState<Message[]>([]),
    [hasMore, setHasMore] = useState(true),
    [busy, setBusy] = useState(false),
    [loadingOlder, setLoadingOlder] = useState(false),
    [formError, setFormError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const { notify } = useApp();
  const messages = Array.from(
    new Map([...older, ...(latest || [])].map((m) => [m.id, m])).values(),
  ).sort((a, b) => a.id - b.id);
  const lastId = latest?.at(-1)?.id;
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lastId]);
  async function loadOlder() {
    if (!messages.length) return;
    setLoadingOlder(true);
    setFormError("");
    try {
      const rows = await api<Message[]>(
        route + (route.includes("?") ? "&" : "?") + "before=" + messages[0].id,
      );
      setOlder([...rows, ...messages]);
      setHasMore(rows.length === 100);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setLoadingOlder(false);
    }
  }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = String(new FormData(form).get("body"));
    setBusy(true);
    setFormError("");
    try {
      await api("messages", { body, userId: riderId });
      form.reset();
      await mutate();
      notify("Message sent.");
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel">
      <div className="section-heading">
        <h3>
          {user.role === "admin"
            ? "Conversation"
            : "Your conversation with Ashish"}
        </h3>
        <button className="text-button" onClick={() => void mutate()}>
          Refresh
        </button>
      </div>
      <p className="muted">
        Private messages · Updates automatically while you’re here.
      </p>
      {error && (
        <p role="alert" className="form-error">
          Couldn’t load messages. Use Refresh to try again.
        </p>
      )}
      {hasMore && (latest?.length === 100 || older.length > 0) && (
        <button
          className="text-button"
          disabled={loadingOlder}
          onClick={loadOlder}
        >
          {loadingOlder ? "Loading…" : "Load earlier messages"}
        </button>
      )}
      <div
        className="messages"
        ref={box}
        aria-live="polite"
        aria-relevant="additions text"
      >
        {isLoading ? (
          <p className="empty">Loading your conversation…</p>
        ) : messages.length ? (
          messages.map((m) => (
            <article
              key={m.id}
              className={"message " + (m.sender_id === user.id ? "own" : "")}
            >
              <small>
                {m.name} · {displayDate(m.created)}
              </small>
              <p>{m.body}</p>
            </article>
          ))
        ) : (
          <p className="empty">
            Start a conversation. Share a goal, ask a question, or discuss your
            coaching plan.
          </p>
        )}
      </div>
      <form onSubmit={send}>
        <label>
          Your message
          <textarea
            name="body"
            required
            maxLength={4000}
            rows={3}
            placeholder="What would you like to work toward?"
          />
        </label>
        <p className="form-error" role="alert">
          {formError}
        </p>
        <button className="button small" disabled={busy}>
          {busy ? "Sending…" : "Send message"}
        </button>
      </form>
    </div>
  );
}
