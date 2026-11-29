"use client";

import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";

// The contact form the chrome contract requires: name attributes the Worker
// reads (email, message), a submit button, and one status line that reports
// whether the message was stored.
export function ContactForm({ strings: s }: { strings: UiStrings }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [status, setStatus] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const payload = {
      email: (form.elements.namedItem("email") as HTMLInputElement).value.trim(),
      message: (form.elements.namedItem("message") as HTMLTextAreaElement).value.trim(),
    };
    setState("sending");
    setStatus(s.formSending);
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setState("sent");
        setStatus(s.formSent);
        form.reset();
      } else {
        setState("error");
        setStatus(s.formError);
      }
    } catch {
      setState("error");
      setStatus(s.formError);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={onSubmit}>
      <div className="field">
        <label className="field-label" htmlFor="contact-email">
          {s.formEmailLabel}
        </label>
        <input
          id="contact-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={s.formEmailPlaceholder}
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="contact-message">
          {s.formMessageLabel}
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          required
          placeholder={s.formMessagePlaceholder}
        />
      </div>
      <div className="contact-actions">
        <button type="submit" className="contact-send" disabled={state === "sending"}>
          {state === "sending" ? s.formSending : s.formSendLabel}
        </button>
        <p
          className="contact-status"
          data-shipsite-status
          role="status"
          aria-live="polite"
          data-ok={state === "sent" ? "true" : undefined}
        >
          {status}
        </p>
      </div>
    </form>
  );
}
