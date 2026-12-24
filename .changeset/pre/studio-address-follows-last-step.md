---
"@tanrei/studio": patch
---

Theme Studio's address follows the last step. The layer is written into the page's address a moment after each step,
packed asynchronously; when a page took longer to pack a step's layer than the person took to the next step (an undo
right after an edit, on a busy machine), the step before's layer came back after the next step's address was written
and was written over it, so the address kept a layer the Studio no longer showed. Now a packed layer is written only if
no later step asked for its own write and no link's layer arrived in the address meanwhile.
