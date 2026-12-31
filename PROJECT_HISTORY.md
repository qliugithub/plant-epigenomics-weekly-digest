# Project history

This log tracks maintenance, verification and release status. It contains no credentials or private reading content.

## 2026-12-31 (Singapore time) — Authentication service recovery

- Goal: restore the existing GitHub OAuth sign-in to the literature workbench.
- Entry point: https://qliugithub.github.io/plant-epigenomics-weekly-digest/?lang=zh&view=import
- Diagnosis: the existing cloud authentication/database service was inactive. Its management status was `INACTIVE`.
- Action: resumed the same project using its managed restore operation, then waited for `COMING_UP` to change to `ACTIVE_HEALTHY`. No schema migration, credential rotation, role/policy change, or subscription upgrade was performed.
- Verification: read-only database health checks passed; the existing access-control policies remained enabled. Real Windows Chrome OAuth sign-in returned to the application, showed the sign-out control, and restored the authorized reading navigation. No user data was modified as part of the repair.
- Release: service restored in place, no application code change or new deployment required.
- Follow-up: monitor service availability and report any repeat pause. The free service may pause again if inactive; see https://supabase.com/docs/guides/platform/free-project-pausing.
