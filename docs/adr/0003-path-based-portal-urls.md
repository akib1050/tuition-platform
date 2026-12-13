# ADR 0003 — Path-based portal URLs

**Status:** Accepted · 2026-12-13

Portals live at `/p/<slug>`. This needs no wildcard DNS or SSL setup, and it works the same locally and on any host. Slugs are 3–40 characters,
lowercase letters, numbers and single hyphens, globally unique, and can't be changed after creation. A reserved list blocks system
words. Subdomains (`slug.example.com`) and custom domains can be added later by mapping hosts to the same slug.
