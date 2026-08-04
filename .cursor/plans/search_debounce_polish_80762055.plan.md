---
name: Search debounce polish
overview: Server-backed admin search already uses `useDebounce` (400ms). The work is to close remaining gaps—premature page-reset refetches, whitespace queries, and result flicker—so behavior fully matches the debounce requirements.
todos:
  - id: normalize-trim
    content: Use trimmed searchQ in students/questions/reports query keys and API params
    status: completed
  - id: defer-page-reset
    content: Move setPage(1) from search onChange to useEffect on searchQ
    status: completed
  - id: keep-previous
    content: "Add placeholderData: keepPreviousData on the three list queries"
    status: completed
  - id: verify-network
    content: Manually verify fewer requests and no flicker on students search
    status: completed
isProject: false
---

# Search Optimization (Debounce Hardening)

## Current state

API-backed search on **Students**, **Questions**, and **Reports** already debounces via [`web/src/hooks/use-debounce.ts`](web/src/hooks/use-debounce.ts) (default **400ms**) before the value enters the React Query key. Assessments search is **client-only** (also debounced; no per-keystroke API).

What still violates the requirements:

```mermaid
sequenceDiagram
  participant User
  participant Input
  participant PageState
  participant Debounce
  participant API
  User->>Input: type while on page 2
  Input->>PageState: setPage(1) immediately
  PageState->>API: refetch with OLD q, page=1
  Note over Debounce: 400ms later
  Debounce->>API: refetch with NEW q, page=1
```

1. **Extra request on keystroke when `page > 1`** — `setPage(1)` runs in `onChange` alongside `setQ` in students/questions/reports, so React Query can refetch immediately with the *old* `debouncedQ` and `page=1`, then again when debounce settles.
2. **Whitespace-only queries** — `if (debouncedQ)` is truthy for `"   "`, so spaces still send `q`.
3. **UI flicker** — no `placeholderData` / previous-data keep, so a new query key can flash empty/skeleton while the latest request loads.

React Query already covers **duplicate identical keys** (`staleTime: 15_000` in [`web/src/lib/query-client.ts`](web/src/lib/query-client.ts)) and **stale responses** (only the active query key drives the UI).

## Approach

Keep the existing 400ms debounce. Fix the three server-search pages the same way Assessments already resets page: **debounce first, then reset page / fetch**.

### 1. Normalize the search term

In each of:

- [`web/src/pages/admin/students.tsx`](web/src/pages/admin/students.tsx)
- [`web/src/pages/admin/questions.tsx`](web/src/pages/admin/questions.tsx)
- [`web/src/pages/admin/reports.tsx`](web/src/pages/admin/reports.tsx)

Derive a trimmed term used for the query key and API param:

```ts
const debouncedQ = useDebounce(q, 400);
const searchQ = debouncedQ.trim();
```

Use `searchQ` in `queryKey` and only `params.set('q', searchQ)` when `searchQ` is non-empty. Whitespace-only input collapses to the unfiltered list (same as empty), with no duplicate “spaces” cache entries.

### 2. Reset page only after debounce settles

Remove `setPage(1)` from search `onChange`. Add:

```ts
useEffect(() => {
  setPage(1);
}, [searchQ]);
```

(Keep immediate `setPage(1)` on non-search filters such as grade/type selects.)

This matches [`web/src/pages/admin/assessments.tsx`](web/src/pages/admin/assessments.tsx) and eliminates the mid-typing page-reset refetch.

### 3. Keep previous results while fetching (no flicker)

On the three list `useQuery` calls, add TanStack Query v5 previous-data placeholder:

```ts
import { keepPreviousData } from '@tanstack/react-query';

// ...
placeholderData: keepPreviousData,
```

Loading indicators:

- Prefer `isPending` (or `isLoading`) for the **first** load only — skeletons stay correct when there is no prior data.
- With previous data kept, subsequent searches stay on the last result set while `isFetching` is true; no skeleton flash. No new spinner required unless one already exists; do not switch tables to `isFetching`-driven full skeletons (that would reintroduce flicker).

### 4. Leave as-is

- [`useDebounce`](web/src/hooks/use-debounce.ts) — already cancels/restarts the timer on each keystroke.
- Assessments client filter — already trimmed + page reset on `debouncedQ`.
- No new shared hook unless duplication becomes painful; three small, parallel edits are enough.

## Expected outcome

| Requirement | How it is met |
|---|---|
| No request per keystroke | Existing 400ms debounce + page reset deferred until `searchQ` changes |
| Cancel pending debounce | Existing `clearTimeout` in `useDebounce` |
| No whitespace-only search | `trim()` + skip empty `q` |
| No duplicate same-term spam | Query key + `staleTime` |
| Latest query wins | React Query active key + `keepPreviousData` for UI |
| Smooth typing / less flicker | Previous rows remain until new data arrives |

## Verification

Manually on Students (also spot-check Questions/Reports):

1. On page 2+, type quickly — Network should show **one** list request after pause, not one on first key + one after debounce.
2. Type only spaces — no `q=` request (or same as empty list key).
3. Type `foo`, wait, type `foo` again — no new network call within stale window.
4. Rapid type/delete — table should not flash empty; results update to the final query.