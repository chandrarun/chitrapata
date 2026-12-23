# Movie Extraction Prompt

Extract structured movie metadata from Kannada cinema source text.

## Output rules
- Return JSON matching the movie extraction schema.
- Include evidence excerpts for every proposed field.
- Never invent release dates, cast, or production credits without source support.
- Preserve Kannada titles when present (`kannadaTitle`).

## Fields
- `title`, `kannadaTitle`, `status`, `genre`, `productionHouse`, `synopsis`
- Related person names mentioned in the same article
