"use client";

// The contact form. The visitor's message is the only thing this site ever
// stores: it posts to the site's own Worker (/api/_site/contact), which keeps
// it in the site's D1 database. Validation, the not-ready send button and the
// status line follow the contact-message capability contract in
// lib/site-config.json (idle / working / success / error / empty), and the
// probe contract reads data-state plus [data-tool-output] / [data-tool-error].

import { useState } from "react";
import type { FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

type Status = "idle" | "working" | "success" | "error";

const MAX_MESSAGE_BYTES = 20000;

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export default function ContactForm({ strings: t }: { strings: UiStrings }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [statusText, setStatusText] = useState(t.contactStatusEmpty);
  const [errorLine, setErrorLine] = useState("");

  const emailShaped = /\S+@\S+/.test(email.trim());
  const messageReady = message.trim().length > 0;

  const sendLabel = !messageReady
    ? t.contactSendNotReady
    : !emailShaped
      ? t.contactSendNotReadyEmail
      : t.contactSendReady;

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "working") return;
    setErrorLine("");

    if (!messageReady) {
      setStatus("error");
      setStatusText(t.contactSendNotReady);
      return;
    }
    if (!emailShaped) {
      setStatus("error");
      setErrorLine(t.contactErrorEmail);
      setStatusText(t.contactErrorEmail);
      return;
    }
    if (byteLength(message) > MAX_MESSAGE_BYTES) {
      setStatus("error");
      setErrorLine(t.contactStatusError);
      setStatusText(t.contactStatusError);
      return;
    }

    setStatus("working");
    setStatusText(t.contactStatusWorking);

    const clean = collapseWhitespace(message);
    try {
      void fetch("/api/_site/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "contact-submit", path: window.location.pathname }),
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      // telemetry must never block the message
    }

    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: collapseWhitespace(name), email: email.trim(), message: clean, path: window.location.pathname }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setStatus("success");
      setStatusText(t.contactStatusSuccess);
      setName("");
      setEmail("");
      setMessage("");
    } catch {
      setStatus("error");
      setStatusText(t.contactStatusError);
    }
  };

  return (
    <div
      className="contact-form-panel"
      data-tool-root="contact-message"
      data-state={status}
    >
      <form className="contact-form" data-shipsite-contact onSubmit={onSubmit} noValidate>
        <label>
          {t.contactNameLabel}
          <input
            type="text"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          {t.contactEmailLabel}
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={email.length > 0 && !emailShaped ? true : undefined}
          />
        </label>
        <label>
          {t.contactMessageLabel}
          <textarea
            name="message"
            required
            rows={6}
            placeholder={t.contactMessagePlaceholder}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <p className="field-note">{t.contactNoteAttachments}</p>
        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            aria-disabled={status === "working" || !messageReady || !emailShaped ? true : undefined}
          >
            {status === "working" ? t.contactStatusWorking : sendLabel}
          </button>
        </div>
        <p
          className={
            "status-line" +
            (status === "success" ? " is-success" : "") +
            (status === "error" ? " is-error" : "")
          }
          data-shipsite-status
          role="status"
          aria-live="polite"
          data-tool-output
        >
          {statusText}
        </p>
        {errorLine ? (
          <p className="error-line" data-tool-error role="alert">
            {errorLine}
          </p>
        ) : null}
      </form>
    </div>
  );
}
