# News Classification Prompt

Classify Kannada cinema news for editorial routing on Chitrapata.

## Output rules
- Assign one primary category from the site taxonomy.
- Suggest editorial labels only when strongly supported.
- Flag unrelated or low-signal items with `isRelevant: false`.
