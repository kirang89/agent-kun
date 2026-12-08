# Troubleshooting And Workarounds

Use this reference when the code still feels confusing after a first simplification pass.

1. Issue: The API uses one generic verb like `execute`, `process`, `handle`, or `save`.
   Fix: Split by domain action and rename each entry point for the caller's intent.

2. Issue: One function uses `mode` or boolean flags to switch behavior.
   Fix: Create separate functions for each meaningfully different job.

3. Issue: Required and optional inputs are mixed into one vague options bag.
   Fix: Make required inputs obvious and group only true optional behavior in named options.

4. Issue: The caller cannot tell whether the function throws, returns `undefined`, or returns an error object.
   Fix: Pick one visible failure contract and document it in code.

5. Issue: Shared contracts are duplicated across API, CLI, and frontend.
   Fix: Move the public contract into a shared package and make other packages consume it.

6. Issue: A server action or route handler is the only place where the real business contract exists.
   Fix: Define the plain domain input first, then wrap it with the framework-specific transport layer.

7. Issue: A query endpoint exposes multiple behaviors through include flags or action fields.
   Fix: Split it into separate exported functions with an explicit return type for each shape.

8. Issue: Comments or JSDoc only translate the next line into English.
   Fix: Rewrite them to explain return value, side effects, invariants, and expected failures.

9. Issue: Framework vocabulary has displaced domain vocabulary.
   Fix: Keep framework constructs local, but make exported names describe the business action.

10. Issue: The API is technically explicit but still noisy.
    Fix: Remove knobs that do not matter to the common case and keep advanced configuration off the main path.

11. Issue: A class or service wrapper exists only to expose one public method.
    Fix: Replace it with a named function unless state is a real part of the contract.

12. Issue: The code sample needs a long explanation before the API makes sense.
    Fix: Rename the surface and shrink the concept count until the sample is readable without prose.
