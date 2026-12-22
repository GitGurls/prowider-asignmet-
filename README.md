# Prowider: lead generation and distribution
Next.js (App Router) + MongoDB.

## Setup
1. Create a MongoDB Atlas cluster (transactions need a replica set; Atlas has one). Allow network access from your host.
2. `cp .env.example .env.local` and fill the three values.
3. `npm install && npm run dev`

Indexes, 8 providers and 3 service rules are set up automatically on first request, without overwriting data.

## Deploy (Vercel)
Push to GitHub, import in Vercel, add the three environment variables, deploy. In Atlas allow 0.0.0.0/0 (demo only) with a strong password.

## API
| Route | Body / query | Result |
|---|---|---|
| POST /api/enquiry | name, mobile, city, service (1–3), description | 201 assigned or pending, 400 invalid, 409 duplicate |
| GET /api/dashboard | none, or id, q, service, page | provider list, or one provider with 5 leads per page |
| POST /api/subscribe | providerId | 201 pending payment |
| POST /api/webhook/payment-success | eventId, paymentId, status (success/failed); header x-signature = hex HMAC-SHA256 of raw body | 200, 400, 401, 404 |
| POST /api/test | action, providerId; header x-admin-key | testing actions |

## Database design
- providers: _id 1–8, services, quota, used, month, active, subscribed
- leads: customer fields, status, reason, providers[]; unique (mobile, service)
- assignments: leadId, providerId, notify, attempts, error; unique (leadId, providerId)
- payments: unique paymentId, status. events: unique eventId (payment history)
- state: allocator sequence and rotation cursor per service

Services and allocation rules are fixed business rules in `lib/leads.js`; rotation position is stored in the database.

## Distribution and concurrency
Lead insert, quota update, rotation move and assignments happen in one transaction. It first increments a shared allocator document, so concurrent allocations get a write conflict and are retried by `withTransaction`, effectively running one at a time. This trades throughput for correctness, which suits this scale.
Mandatory providers are checked first. If any is inactive or full, or the pool is too small, nothing is assigned and the lead is saved as pending with a reason. Rotation is round robin and skips ineligible providers. Months follow Asia/Kolkata.

## Webhook security
HMAC-SHA256 with a timing-safe comparison. The unique eventId and the pending-only status change, inside one transaction, mean a payment resets quota at most once. The frontend cannot activate a subscription. Test signing happens on the server.

## Notifications
Email is simulated. Rows start unsent, are claimed atomically, and can be retried without creating assignments. A claim stuck for 60 s can be retried.

## Assumptions and limits
- A successful payment resets the used count to 0, so a provider can receive more than 10 leads in that calendar month.
- The dashboard is public as the brief asks for a testing view; real use needs provider login.
- Updates use 3 s polling (works on serverless).
- /api/subscribe has no provider authentication.
