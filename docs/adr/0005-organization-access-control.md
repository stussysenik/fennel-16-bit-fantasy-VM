# Organization-Based Access Control

Access control is organization-centric, not cartridge-centric. Users belong to organizations with roles (owner, admin, editor, viewer). Permissions are derived from roles, not assigned per-cartridge. This keeps the permission model simple: a user's role in an org determines what they can do with all cartridges in that org. The tradeoff: you can't share a single cartridge with someone outside your org without making it public. This is intentional — the primary use case is teams managing their cartridge portfolios, not individual file sharing.
