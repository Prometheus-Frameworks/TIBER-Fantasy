# Rookie Alpha file checks

This optional diagnostic covers the **2026 pre-draft JSON** loaded by
`RookieArtifactClient`. It reads local files only. The default is **off**.
Warn mode never gates the board or Management. A readable but altered file
can still reach the adapter. File identity says nothing about whether the
adapter preserves scores and ranks, whether the data is fresh, or whether
the source is approved for another use.

## Configuration

The client reads configuration at construction. Existing artifact selection
and the integration switch are documented in [the handoff](ROOKIE_PROMOTED_HANDOFF.md).

| Variable | Behavior |
| --- | --- |
| `ROOKIE_ALPHA_INTEGRITY_MODE` | Only `warn` enables observation. Missing, `off` and other values skip registry I/O and diagnostics. |
| `ROOKIE_ALPHA_INTEGRITY_REGISTRY_PATH` | Local registry file. Defaults to `exports/promoted_integrity_registry_v0.json` under the same producer root for the canonical layout. Required for a detached copy. |
| `ROOKIE_ALPHA_INTEGRITY_RESOURCE` | For a detached copy, set exactly `exports/promoted/rookie-alpha/2026_rookie_alpha_predraft_v0.json`. A different binding cannot qualify. |

A directory uses the requested season or current UTC year. A single file
with no season is recognized by the 2026 filename or explicit resource.
The filename alone never supplies a registry for a detached copy.
Non-2026 requests skip observation. Use a local regular registry file of at
most 1 MiB. The reader never opens paths listed inside the registry.

## Reading the diagnostic

Look for `[rookieAlphaIntegrity]`. Each client reports its first result,
changes and recovery, then throttles identical states for six hours.
The record includes the expected commit and digests, observed byte count
and digests, and separate file, registry entry and shape results. A copied
file has no verified checkout commit. No player data or local path is
included in this diagnostic.

| Status | Interpretation and action |
| --- | --- |
| `match` | Both pins and the exact registry entry match. Check `shape` separately. |
| `superseded` | Known pre-regrade pair. Check the sync source before replacing either file. |
| `digest_mismatch` | Byte count or SHA-256 differs from the local entry. Investigate the copy and registry together. |
| `registry_changed`, `unreviewed_pair` | The entry agrees locally but the registry or pair differs from the reviewed release. Review before changing any pin. |
| `registry_missing`, `registry_unreadable`, `resource_unmapped` | Check the mount, configuration and binding. A matching file digest alone is insufficient. |
| Other registry, family or entry errors | Check registry v0.2.0, unique family and paths, sizes and hashes. Do not select a different family by basename. |

The shape check covers season, model, player identity, Alpha score and rank.
The producer declares `rookie-alpha-predraft-v0.5.0` on `model.model_version`
and has no root schema version. Null stays distinct from zero. The existing
adapter and freshness assessment remain independent.

## Reviewing a new pin

1. Compare the [reviewed export](https://github.com/Prometheus-Frameworks/TIBER-Rookies/blob/74df1862edca42e25de80b9da04e4bbdad6ba593/exports/promoted/rookie-alpha/2026_rookie_alpha_predraft_v0.json),
   [registry](https://github.com/Prometheus-Frameworks/TIBER-Rookies/blob/74df1862edca42e25de80b9da04e4bbdad6ba593/exports/promoted_integrity_registry_v0.json)
   and [manifest](https://github.com/Prometheus-Frameworks/TIBER-Rookies/blob/74df1862edca42e25de80b9da04e4bbdad6ba593/exports/promoted/rookie-alpha/2026_manifest.json)
   with the proposed immutable producer revision. Measure raw bytes, including final newlines.
2. Verify the manifest output and the unique `rookie-alpha` entry against
   the JSON. Inspect changed grades and evidence. Record why the previous
   pair is superseded. Check unrelated registry changes too.
3. Update the consumer pins only through review. Run
   `node --import tsx --test tests/rookieAlphaIntegrity.test.ts` and replay
   the approved files locally. Keep producer payloads out of the fixtures.

See [Ops #115](https://github.com/Prometheus-Frameworks/TIBER-Ops/issues/115).
Runtime enablement and blocking behavior require separate decisions.
