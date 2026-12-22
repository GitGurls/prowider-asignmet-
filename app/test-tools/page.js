"use client";
import { useState } from "react";

export default function Page() {
  const [key, setKey] = useState(""), [pid, setPid] = useState(1), [out, setOut] = useState(""), [busy, setBusy] = useState(false);
  const post = async (url, body) => {
    const res = await fetch(url, { method: "POST", headers: { "x-admin-key": key }, body: JSON.stringify(body) });
    return { http: res.status, ...{ result: await res.json().catch(() => null) } };
  };
  async function run(fn) {
    setBusy(true); setOut("Running…");
    try {
      const auth = await post("/api/test", { action: "status" });
      setOut(JSON.stringify(auth.http === 200 ? await fn() : auth, null, 2));
    } catch (e) { setOut(String(e)); }
    setBusy(false);
  }
  const lead = (failEmail) => post("/api/enquiry", {
    name: "Test Customer", city: "Lucknow", description: "Generated test enquiry", failEmail,
    mobile: "9" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"), service: 1 + Math.floor(Math.random() * 3),
  });
  const many = (n) => Promise.all(Array.from({ length: n }, () => lead(false)));
  const act = (action) => () => post("/api/test", { action, providerId: pid });
  const buttons = [
    ["Generate test lead", () => lead(false)], ["Generate 10 at once", () => many(10)], ["Generate 20 at once", () => many(20)],
    ["Lead with failing email", () => lead(true)], ["Successful payment", act("success")], ["Failed payment", act("failed")],
    ["Duplicate webhooks", act("duplicate")], ["Invalid signature", act("badSignature")], ["Quotas and pending leads", act("status")],
    ["Retry pending leads", act("retryLeads")], ["Retry notifications", act("retryEmails")], ["Toggle provider active", act("toggle")],
  ];
  return (<>
    <h1>Test tools</h1>
    <div className="row">
      <input type="password" aria-label="Admin key" placeholder="Admin key" value={key} onChange={(e) => setKey(e.target.value)} />
      <select aria-label="Provider" value={pid} onChange={(e) => setPid(Number(e.target.value))}>{[1,2,3,4,5,6,7,8].map((n) => <option key={n} value={n}>Provider {n}</option>)}</select>
    </div>
    <div className="row">{buttons.map(([label, fn]) => <button key={label} disabled={busy} onClick={() => run(fn)}>{label}</button>)}</div>
    <pre role="status">{out}</pre>
  </>);
}
