"use client";
import { useEffect, useState } from "react";

function Card({ id, q, service }) {
  const [d, setD] = useState(null), [page, setPage] = useState(1);
  useEffect(() => setPage(1), [q, service]);
  useEffect(() => {
    let live = true, timer;
    // Next poll is scheduled only after this one ends, so requests never pile up.
    async function load() {
      try {
        const res = await fetch(`/api/dashboard?${new URLSearchParams({ id, q, service, page })}`, { cache: "no-store" });
        if (res.ok && live) setD(await res.json());
      } catch {}
      if (live) timer = setTimeout(load, 3000);
    }
    load();
    return () => { live = false; clearTimeout(timer); };
  }, [id, q, service, page]);
  if (!d) return <section>Loading…</section>;
  return (<section>
    <h2>{d.name}{d.active ? "" : " (inactive)"}</h2>
    <p>Services: {d.services.join(", ")}<br />Monthly quota: {d.quota}<br />Total leads received: {d.total}<br />Remaining quota: {d.remaining}<br />Subscription: {d.subscribed ? "Active" : "None"}</p>
    <ul>{d.rows.map((l) => <li key={l._id}><b>{l.name}</b>, {l.mobile}, {l.city}, Service {l.service}<br />{l.description}<br /><small>{new Date(l.createdAt).toLocaleString("en-IN")}</small></li>)}</ul>
    {!d.rows.length && <p>No leads to show.</p>}
    <div className="row"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {d.pages}</span><button disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Next</button></div>
  </section>);
}

export default function Page() {
  const [q, setQ] = useState(""), [service, setService] = useState("");
  return (<>
    <h1>Provider dashboard</h1>
    <div className="row">
      <input aria-label="Search leads" placeholder="Search name, mobile, city" value={q} onChange={(e) => setQ(e.target.value)} />
      <select aria-label="Service filter" value={service} onChange={(e) => setService(e.target.value)}><option value="">All services</option>{[1,2,3].map((n) => <option key={n} value={n}>Service {n}</option>)}</select>
    </div>
    <div className="grid">{[1,2,3,4,5,6,7,8].map((id) => <Card key={id} id={id} q={q} service={service} />)}</div>
  </>);
}
