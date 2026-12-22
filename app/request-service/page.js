"use client";
import { useState } from "react";

export default function Page() {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/enquiry", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const d = await res.json();
      if (res.ok) { form.reset(); setMsg("Enquiry submitted. Our providers will contact you."); } else setMsg(d.error);
    } catch { setMsg("Network error. Please try again."); }
    setBusy(false);
  }
  return (<>
    <h1>Request a service</h1>
    <form onSubmit={submit}>
      <label>Name<input name="name" required minLength={2} maxLength={80} /></label>
      <label>Mobile number<input name="mobile" required pattern="[6-9][0-9]{9}" inputMode="numeric" maxLength={10} /></label>
      <label>City<input name="city" required minLength={2} maxLength={60} /></label>
      <label>Service type<select name="service" required defaultValue=""><option value="" disabled>Choose</option>{[1,2,3].map((n) => <option key={n} value={n}>Service {n}</option>)}</select></label>
      <label>Requirement<textarea name="description" required minLength={5} maxLength={1000} rows={4} /></label>
      <button disabled={busy}>{busy ? "Submitting…" : "Submit enquiry"}</button>
      <p role="status">{msg}</p>
    </form>
  </>);
}
