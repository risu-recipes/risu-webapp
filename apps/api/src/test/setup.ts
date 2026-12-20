import process from "node:process";

// A zone far from UTC, with daylight saving: code that assumes the server runs in UTC fails here instead of at a user
process.env.TZ = "Pacific/Auckland";
