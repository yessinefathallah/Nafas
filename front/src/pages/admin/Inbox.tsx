import { useState, useEffect } from "react";
import { request, type ContactMessage } from "../../services/api";
type Contact = { _id: string; email: string; createdAt: string };
type Message = Contact & ContactMessage;
export function Inbox() {
  const [data, set] = useState<{
    messages: Message[];
    subscribers: Contact[];
  }>();
  const [error, report] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    Promise.all([
      request<Message[]>("GET", "/admin/messages", undefined, abort.signal),
      request<Contact[]>("GET", "/admin/newsletter", undefined, abort.signal),
    ])
      .then(([messages, subscribers]) => set({ messages, subscribers }))
      .catch(() => {
        if (!abort.signal.aborted) report(true);
      });
    return () => abort.abort();
  }, []);
  if (error) return <p role="alert">La boîte de réception est indisponible.</p>;
  if (!data) return <p role="status">Chargement des messages…</p>;
  return (
    <>
      <div className="desk-title">
        <h1>Messages</h1>
      </div>
      <div className="desk-split">
        <section className="desk-panel">
          <h2>Demandes de contact</h2>
          {!data.messages.length && (
            <p className="desk-empty">Aucun message reçu.</p>
          )}
          {data.messages.map((m) => (
            <article className="desk-line" key={m._id}>
              <strong>{m.subject}</strong>
              <p>
                {m.name} · {new Date(m.createdAt).toLocaleString("fr-FR")}
              </p>
              <a className="underline" href={"mailto:" + m.email}>
                {m.email}
              </a>
              <p className="mt-4 whitespace-pre-wrap">{m.message}</p>
            </article>
          ))}
        </section>
        <section className="desk-panel">
          <h2>La lettre NAFAS</h2>
          <p>
            {data.subscribers.length} inscription
            {data.subscribers.length === 1 ? "" : "s"}
          </p>
          {data.subscribers.map((s) => (
            <p key={s._id} className="mt-4">
              {s.email}
              <br />
              <small>{new Date(s.createdAt).toLocaleDateString("fr-FR")}</small>
            </p>
          ))}
        </section>
      </div>
    </>
  );
}
