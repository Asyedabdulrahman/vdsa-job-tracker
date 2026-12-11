# Saved UI versions

Each folder holds screenshots of a UI version we liked, plus the commit to go back to.

| Name | Commit | Look |
|---|---|---|
| `v5-indigo` | `c7afe98` | Cool slate grays, one indigo brand colour (#4f46e5), "V" logo |

To bring a saved look back, restore its colour tokens from that commit:

```bash
git show c7afe98:app/globals.css
```
