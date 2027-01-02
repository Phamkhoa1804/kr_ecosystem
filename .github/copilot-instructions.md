# KR Ecosystem UI guidance

For interface design, interaction, accessibility, responsive behavior, or motion changes, read `.agents/skills/ui-ux-pro-max/SKILL.md` and use its local search data/scripts for relevant recommendations.

Keep the KR Design System as the brand source of truth: light gray and white surfaces, charcoal structure, and KR orange. Use semantic SVG icons, visible keyboard focus, touch-sized controls, and honor `prefers-reduced-motion`. This repository is plain HTML, CSS, and JavaScript; preserve that stack unless the project owner requests a change.

This website is a multi-application KR plugin library. `data/applications.json` registers applications and points to their catalog JSON; the current SketchUp catalog is `data/plugins.json`. Add plugin packages using `files/<application-id>/<plugin-slug>/<version>/` and list their relative URLs in each release manifest. The renderer derives application tabs, categories, newest versions, and older-version lists from data; avoid host-specific rendering branches.

Do not imply a plugin is downloadable unless its release manifest contains a real package path. Account auth/profile use Supabase configured through `data/auth-config.json` and `supabase/migrations/001_accounts.sql`; never place a service-role key, passwords, profile PII, activation secrets, or private download history in this public repository. Respect and preserve RLS policies. Client code must not write download-history or activation rows; those require a trusted server/Edge Function. Public repository packages remain public and cannot be protected by client-side sign-in.
