# ADR 0001: Melody v1 uses fresh PostgreSQL identities

Status: Accepted

## Decision

Melody v1 starts with new Auth.js identities and PostgreSQL-backed application state. The legacy `melody.sqlite`, `melody-lexicon.sqlite`, and browser databases keyed to the old identity scheme are not imported into production v1.

Legacy server databases are archived outside the repository with restricted permissions, integrity results, hashes, table counts, the source Git commit, and a minimum 90-day retention period. They remain available for audit and isolated recovery only. They must never be copied back into the v1 runtime directory or exposed through a container build context.

Administrator access is created after the first OAuth login with the trusted `admin:grant` command. The public credential administrator flow remains retired.

## Recovery boundary

Recovery of legacy data requires an isolated checkout of the legacy application version, a separate port, non-production OAuth callbacks, and non-production model credentials. Production v1 will not regain a SQLite compatibility path. Changing this decision requires a separately reviewed import design and an explicit data-governance decision.

## Client data

Existing IndexedDB databases can remain on a user's device but are not attached to the new PostgreSQL identity. Melody v1 does not automatically delete browser data belonging to an older identity.
