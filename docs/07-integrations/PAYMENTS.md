# Payments — LevelUP

## Status

**Not implemented in current project.**

No payment provider SDK, webhook routes, subscription models, invoices, or checkout UI exist under `api/src` or `web/src`.

---

## Evidence

- `api/prisma/schema.prisma` has no Payment/Subscription/Plan models.
- `api/package.json` has no Stripe/PayPal/etc. dependencies.
- Grep of runtime `api/src` and `web/src` finds no payment integration code.
- Product is school assessment tooling without billing flows in the SPA routes (`web/src/App.tsx`).

---

## Related non-payment concepts

| Concept | Notes |
|---------|-------|
| `passingScore` | Academic pass threshold, not money |
| Admin user accounts | Free local accounts; no seats billing |

---

## Rebuild guidance

Payments for LevelUP-2 would be net-new. Current behavioral parity requires **no** payment integration.
