# Stats Verification Center

The center reports fields present in the published match JSON and compares listed scorer-goal totals with recorded final scores. It does not claim that an original paper match sheet was independently reviewed. A sheet is considered linked only when a match record includes a sheet attachment URL field.

`data/shared/stat-corrections.json` is the dated correction register. It is currently empty because the available project data has no dated correction log. Do not backfill it from memory. Add an entry only when the correction date and source are documented:

```json
{
  "corrections": [
    {
      "season": "2026",
      "matchId": "source-match-id",
      "field": "scorers",
      "correctedAt": "2026-08-01",
      "source": "Identifiable official source",
      "note": "What was corrected and why"
    }
  ]
}
```

The register is read-only in the public website. It must not be used to infer any missing score, scorer, assist, or shot value.
