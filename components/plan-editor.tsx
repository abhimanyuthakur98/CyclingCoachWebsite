"use client";
import { useState, type FormEvent } from "react";
import { Modal } from "./modal";
import type { Plan } from "@/lib/types";
import { api } from "@/lib/client";
import { planSchema } from "@/lib/validation";
export function PlanEditor({
  plan,
  onClose,
  onSaved,
}: {
  plan?: Plan;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const data = new FormData(e.currentTarget);
    const result = planSchema.safeParse({
      id: plan?.id,
      name: data.get("name"),
      description: data.get("description"),
      price: Number(data.get("price")),
      period: data.get("period"),
      offer: data.get("offer"),
      features: String(data.get("features"))
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      active: data.has("active"),
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      await api("plans", result.data);
      await onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      label={plan ? "Edit coaching plan" : "Create coaching plan"}
      onClose={onClose}
    >
      <h2>{plan ? "Edit coaching plan" : "Create a coaching plan"}</h2>
      <form onSubmit={submit}>
        <label>
          Plan name
          <input
            name="name"
            required
            maxLength={80}
            defaultValue={plan?.name}
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            required
            maxLength={500}
            defaultValue={plan?.description}
          />
        </label>
        <div className="form-row">
          <label>
            Price (₹)
            <input
              name="price"
              type="number"
              min={0}
              max={1000000}
              step={1}
              required
              defaultValue={plan?.price}
            />
          </label>
          <label>
            Billing period
            <input
              name="period"
              required
              maxLength={30}
              defaultValue={plan?.period || "month"}
            />
          </label>
        </div>
        <label>
          Features (one per line)
          <textarea
            name="features"
            required
            rows={5}
            defaultValue={plan?.features.join("\n")}
          />
        </label>
        <label>
          Offer or label
          <input name="offer" maxLength={100} defaultValue={plan?.offer} />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            name="active"
            defaultChecked={plan ? !!plan.active : true}
          />
          Published on the website
        </label>
        <p role="alert" className="form-error">
          {error}
        </p>
        <button className="button full" disabled={busy}>
          {busy ? "Saving…" : "Save plan"}
        </button>
      </form>
    </Modal>
  );
}
