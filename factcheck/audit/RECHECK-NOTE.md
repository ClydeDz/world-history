# Re-check pass (second source required)

Same rules as INSTRUCTIONS.md, with these changes:
- An earlier reviewer could not search enough for these lines. Some have only a Wikipedia page as a source and some had no check at all. Treat every line in your chunk as unchecked.
- For each line, find at least ONE source that is NOT Wikipedia and not a Wikipedia mirror (Wikiwand and similar sites do not count). Good sources: Britannica, the Met, the British Museum, UNESCO, national archives, university pages, Nobel Prize site, NASA, journals, World History Encyclopedia, EBSCO research starters.
- Use WebFetch to open a page when a search snippet is not enough. Some sites refuse fetches. If so, try another site.
- Use AT MOST 34 WebSearch calls in total, because the search budget is shared by several agents. One search may cover two or three related lines. Use WebFetch for more evidence.
- If you cannot find a non-Wikipedia source for a line after a fair try, do NOT put it in "verified". Put it in "findings" with severity "unsure", field "remove", and reason "no second source found". Do not use "remove" because the claim is false: use it only to mean "not confirmed".
