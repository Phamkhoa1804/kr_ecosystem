# Plugin packages

Place public installable packages under `files/<application-id>/<plugin-slug>/<version>/`.

Example: `files/sketchup/kr_ai_mcp/1.0.7/kr_ai_mcp_v1.0.7.rbz`.

Then add that relative URL to the matching release's `packages` array in its catalog JSON. Keep version metadata and the physical file path aligned. These files are public when this repository is public.
