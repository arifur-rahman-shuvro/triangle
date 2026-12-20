import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No ISR/data cache needed yet: all pages are per-user and server-rendered.
export default defineCloudflareConfig();
