# OrderDesk BD

**A full-stack order fulfillment demo for Bangladesh e-commerce.** Built as a standalone portfolio project for Badol SK / [SK IT SOLUTIONS](https://elite.skitsolutionsbd.com/). It uses synthetic data only: no client code, customer details, real payments, or third-party services.

## Run it locally

Requires Node.js 20 or newer. No package installation or credentials needed.

```sh
npm start
npm test
```

Run the test command in a separate terminal, or stop the server first. Open **http://127.0.0.1:3000** to use the dashboard. Filter by status, advance an order, and watch the counts update. Restarting the server restores the sample data.

## What it demonstrates

- A responsive operations dashboard with status filters and amounts in Bangladeshi taka.
- A small HTTP API that owns order state rather than trusting the browser.
- One-way fulfillment transitions: **Pending → Packed → Shipped → Delivered**. The API rejects skips, reversals, and unknown orders.
- Automated tests for the main API routes and representative failure cases.

```text
Browser dashboard  ← JSON over same-origin HTTP →  Node.js server
                                                    └── In-memory demo orders
```

| Endpoint | Result |
| --- | --- |
| `GET /api/orders` | Lists the synthetic orders and their current state. |
| `PATCH /api/orders/:id` | Accepts the next `status` as JSON and returns the updated order. |

## Scope and trade-offs

This demo prioritizes easy review: no dependency install, no database provisioning, and a fresh dataset after each restart. It is not a production admin panel and deliberately defaults to a loopback address. Before deployment for real orders, add authentication and authorization, durable storage, audit logging, and payment handling appropriate to the business. This project does not represent the private architecture of a client site.
