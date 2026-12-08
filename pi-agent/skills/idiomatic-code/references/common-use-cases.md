# Common Use Cases

Use these patterns when the user wants a concrete rewrite path, not just general principles.

1. Rewrite a generic `execute`, `handle`, or `save` API into named functions.
2. Split one function with `mode` or boolean behavior flags into separate domain actions.
3. Move a shared contract into a shared package so API, CLI, and frontend consume one type.
4. Add `returns` validators to Convex public functions so the frontend gets a visible contract.
5. Pull `FormData`, `Request`, and server/client wrappers to the edge and expose a plain function underneath.
6. Replace `undefined` or ad hoc error strings with a visible failure contract.
7. Rename exported symbols so the call site uses domain words instead of framework words.
8. Rewrite comments and JSDoc so they explain return value, side effects, and expected failures.

## Default Rewrite Order

1. Name the actual job.
2. Reduce entry points.
3. Make the input shape obvious.
4. Make failure behavior obvious.
5. Keep framework boundaries at the edge.
6. Rewrite comments last.
