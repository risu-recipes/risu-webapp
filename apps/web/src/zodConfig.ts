import { z } from "zod";

// zod's `new Function` probe violates the CSP (no 'unsafe-eval'). Must be index.tsx's first import
z.config({ jitless: true });
