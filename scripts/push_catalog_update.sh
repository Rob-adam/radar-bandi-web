#!/usr/bin/env bash
# Publish only fresh generated data. If main advances, regenerate on the new base
# instead of merging stale JSON or overwriting a concurrent editorial decision.
set -euo pipefail

generated=(
  public/radar_bandi_source_checks.json public/radar_bandi_auto.json
  public/radar_bandi_coverage.json public/radar_bandi_catalogo_extra.json
  public/radar_bandi_publication.json public/radar_bandi_discovery_audit.json
  public/radar_bandi_programmati.json
  data/radar_bandi_state.json data/radar_bandi_ai_queue.json
  data/radar_bandi_enrichment.json
)

regenerate() {
  python -m unittest discover -s tests -p test_pipeline.py
  python scripts/update_bandi.py
  if ! timeout 10m python scripts/er_discovery.py; then
    echo "Fallback Emilia-Romagna non riuscito; proseguo come nel workflow." >&2
  fi
  python scripts/er_watchlist.py
  python scripts/validate_er_existing.py
  python scripts/piemonte_watchlist.py
  python scripts/reconcile_bandi.py
  python scripts/triage_bandi.py
  python scripts/enrich_bandi.py
  python scripts/reconcile_bandi.py
  python scripts/triage_bandi.py
  python scripts/publish_reviewed_bandi.py
  python scripts/check_verified_sources.py
  python scripts/audit_coverage.py
  git add -- "${generated[@]}"
  if ! git diff --cached --quiet; then
    git commit -m "Aggiornamento incrementale bandi"
  fi
}

publish() {
  local base remote path allowed
  # The workflow calls this after its own generated-data commit.
  base=$(git rev-parse HEAD^)
  for attempt in 1 2 3; do
    if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
      echo "Working tree not clean; publication stopped." >&2
      return 1
    fi
    git fetch origin main
    remote=$(git rev-parse origin/main)
    if [[ "$remote" != "$base" ]]; then
      # Never discard a non-generated local commit or uncommitted changes.
      if [[ "$(git rev-parse HEAD)" != "$base" ]]; then
        if [[ "$(git rev-parse HEAD^)" != "$base" || "$(git log -1 --format=%s)" != "Aggiornamento incrementale bandi" ]]; then
          echo "Unexpected local commit; publication stopped." >&2
          return 1
        fi
        while IFS= read -r path; do
          allowed=false
          for item in "${generated[@]}"; do
            if [[ "$path" == "$item" ]]; then allowed=true; break; fi
          done
          if [[ "$allowed" != true ]]; then
            echo "Unexpected changed path; publication stopped: $path" >&2
            return 1
          fi
        done < <(git diff --name-only "$base" HEAD)
      fi
      echo "main advanced during collection; regenerating on $remote (attempt $attempt/3)."
      git reset --keep "$remote"
      base=$remote
      regenerate
    fi
    # A normal push also protects against a race after the fetch.
    if git push origin HEAD:main; then
      if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
        echo "catalog_commit=$(git rev-parse HEAD)" >> "$GITHUB_OUTPUT"
      fi
      return 0
    fi
  done
  echo "Catalog publication failed after three attempts; no forced update performed." >&2
  return 1
}

publish
