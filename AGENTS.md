# AGENTS.md

## Commands

### Frontend (`event-planner-app-frontend`)
```sh
npm run dev
npm run build
npm run lint
```

### Backend (`event-planner-app-backend`)
```sh
python app.py
flask db migrate -m "<message>"
flask db upgrade
pip install -r requirements.txt
```

---

## Tech Stack

### Frontend
- React
- TypeScript (strict)
- Redux Toolkit + RTK Query
- Tailwind CSS v4

### Backend
- Flask
- SQLAlchemy
- Marshmallow
- Alembic

---

## Backend Rules

- Protected routes use `@login_required` and **must** accept `user_id: int`.
- Always return responses with `api_response(...)`; never return raw dictionaries.
- Catch custom exceptions from `exceptions.py` and return them with `api_response`.
- Models using `AuditMixin` must populate `created_by_id` and `updated_by_id`.
- Validate all request payloads with Marshmallow.
- Use Alembic migrations for every database schema change.
- Perform authorization checks before modifying trip resources.
- Reuse shared AI functions in `src/services/ai_services.py`; don't duplicate prompt logic.
- Follow the ruff rules (https://docs.astral.sh/ruff/rules/). Code should pass at least the E, F, W, B, C4, SIM, UP, RET, ERA, PIE and RUF rule sets at the default line length of 88.

---

## Frontend Rules

- Use strict TypeScript; avoid `any`.
- Keep `credentials: "include"` in `apiSlice.ts`.
- Use RTK Query cache tags for automatic invalidation.
- Register new pages as lazy imports in `App.tsx` and wrap them with the correct auth guard.
- Use shared date helpers from `utils/dateFormattors.ts`.
- Never hardcode colours; use semantic theme classes (`bg-canvas`, `bg-brand-primary`, `text-text-primary`, etc.).
- Use shared component classes (`card`, `btn-primary`, `btn-secondary`, `btn-error`, `modal`, `form-input`, etc.).
- Use yup schemas to validate forms and useForm to simplify form logic
- Use date-fns for date logic
- Provide consistent user feedback for all API mutations using `toast` from `sonner`. After every create, update, delete, or other state-changing request, show a success toast on completion or an error toast if the request fails. Display the API error message when available; otherwise, show a meaningful fallback message. Do not rely solely on console logs for user-facing feedback.
- Use the `StateGate` component for all API-driven UI states instead of rendering loading, error, or empty states manually. Pass the appropriate `loadingStateProps`, `errorStateProps`, and `emptyStateProps`, and render the page content as `children`. Use `customSkeleton` when a page-specific loading skeleton is required.

---

## Important Files

### Backend
- `src/middleware/login_required.py`
- `src/models/audit_mixins.py`
- `src/utils/format_response.py`
- `src/exceptions.py`
- `src/services/ai_services.py`

### Frontend
- `src/App.tsx`
- `src/features/api/apiSlice.ts`
- `src/store.ts`
- `src/utils/dateFormattors.ts`
- `src/index.css`
- `src/features/api/utils.ts`
- `src/components/StateGate.tsx`
- `src/components/FormInput.tsx`

## General

- Follow existing project patterns before introducing new ones.
- Prefer modifying existing code over creating duplicate abstractions.
- Keep changes minimal and consistent with the surrounding code.
- Do not add dependencies unless necessary.
- Ask before making breaking architectural changes.
- Don't add comments that restate the code; let variable and function names speak for themselves. Comment only the non-obvious *why* or a contract the code can't show.
- Never use list, dict, set or generator comprehensions in Python; use plain loops.
- Prefer plain loops over filter/map/flatMap chains in TypeScript. One simple `.map` or `.filter` is fine.

## Coding Standards

- Use modern Python (3.11+: `X | None`, `StrEnum`, `ClassVar`, `dataclass(frozen=True)`) and strict TypeScript.
- Follow KISS, SOLID and DRY. Use abstractions and design patterns only where they pay for themselves; do not over-engineer.
- Single responsibility: each function, class and module does one thing. Keep them short and single-purpose.
- Open/closed: add a new kind of thing by adding a class or registry entry (as with `AiTaskHandler`, `EntityValidator` and `ChangeSetApplier`), not by growing an `if`/`elif` chain.
- Do not add unnecessary checks or guards. Trust Marshmallow schemas, `@login_required`, the access decorators and the type system.
- Reuse existing code before writing new code, and extract shared logic rather than copy it.
- Keep files and functions small, with a single responsibility.
- Model data with sensible abstractions: frozen dataclasses in Python and interfaces or types in TypeScript. Don't pass loose `dict[str, Any]`, tuples or untyped JSON around when a named shape fits.
- Type everything. Python functions always have type hints for parameters and return values. TypeScript never uses `any` or vague types such as `object`, `{}` or `Function`; describe object shapes with interfaces.
- Keep one vocabulary. Use the project's existing names for domain concepts (trip, itinerary, event, accommodation, wishlist item, packing item, preferences, AI task, proposal) in code, tests and UI text, and never introduce synonyms (an accommodation is not a "stay").
- Python must pass ruff (E, F, W, B, C4, SIM, UP, RET, ERA, PIE and RUF at line length 88) and TypeScript must pass `npm run lint`.
