import { z } from "zod";

// zod probes for `new Function` while it builds its first object schema, and the Content-Security-Policy (no
// 'unsafe-eval') reports that probe as a violation. This module must be the first import of index.tsx.
z.config({ jitless: true });
