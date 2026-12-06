"use client";
import { useState, type FormEvent } from "react";
import useSWR from "swr";
import { api } from "@/lib/client";
import type { User, ProviderStatus } from "@/lib/types";
import { Modal } from "./modal";
import { ProviderIcon } from "./provider-icon";
export default function AuthDialog({
  mode,
  setMode,
  pendingPlan,
  initialError,
  onClose,
  onSuccess,
}: {
  mode: "login" | "signup";
  setMode: (mode: "login" | "signup") => void;
  pendingPlan?: number;
  initialError: string;
  onClose: () => void;
  onSuccess: (user: User) => Promise<void>;
}) {
  const { data: providers } = useSWR<ProviderStatus>("auth/providers");
  const [error, setError] = useState(initialError),
    [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await api<{ user: User }>(mode, data);
      await onSuccess(result.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function social(provider: "google" | "apple") {
    if (!providers?.[provider].enabled) {
      setError(
        providers?.[provider].message ||
          "Sign-in is unavailable. Please use email.",
      );
      return;
    }
    window.location.assign(
      "/api/auth/" +
        provider +
        "/start" +
        (pendingPlan ? "?plan=" + pendingPlan : ""),
    );
  }
  return (
    <Modal
      label={mode === "login" ? "Log in" : "Create account"}
      onClose={onClose}
    >
      <span className="eyebrow">YOUR NEXT CHAPTER</span>
      <h2>
        {mode === "signup" ? "Find your starting line." : "Welcome back."}
      </h2>
      <div className="social-signin">
        {(["google", "apple"] as const).map((provider) => (
          <button
            key={provider}
            type="button"
            className={
              "social-button " + (provider === "apple" ? "apple-button" : "")
            }
            onClick={() => social(provider)}
            disabled={busy}
          >
            <ProviderIcon provider={provider} />
            Continue with {provider === "google" ? "Google" : "Apple"}
          </button>
        ))}
      </div>
      <div className="auth-divider">
        <span>or continue with email</span>
      </div>
      <form onSubmit={submit}>
        {mode === "signup" && (
          <>
            <label>
              Your name
              <input name="name" autoComplete="name" required maxLength={100} />
            </label>
            <label>
              Your cycling goal
              <textarea
                name="goals"
                maxLength={2000}
                placeholder="A first century ride, a faster race, more consistency…"
              />
            </label>
          </>
        )}
        <label>
          Email address
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete={
              mode === "signup" ? "new-password" : "current-password"
            }
            minLength={mode === "signup" ? 12 : 1}
            maxLength={128}
            required
          />
        </label>
        {mode === "signup" && (
          <p className="muted">Use at least 12 characters.</p>
        )}
        <p className="form-error" role="alert">
          {error}
        </p>
        <button className="button full" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "signup"
              ? "Create your account"
              : "Log in"}
        </button>
      </form>
      <button
        className="text-button full"
        disabled={busy}
        onClick={() => {
          setMode(mode === "signup" ? "login" : "signup");
          setError("");
        }}
      >
        {mode === "signup"
          ? "Already a member? Log in"
          : "New here? Create an account"}
      </button>
    </Modal>
  );
}
