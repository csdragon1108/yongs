-- One-time, explicitly requested restoration of two analyzed KRX symbols.
-- Preserve any other exclusions, additions, labels, and both markets' snapshots.
UPDATE watchlists
SET data = json_set(
  data,
  '$.out',
  json((SELECT json_group_array(e.value)
        FROM json_each(watchlists.data, '$.out') AS e
        WHERE e.value NOT IN ('352820', '000660')))
), rev = rev + 1
WHERE market = 'kr'
AND EXISTS (SELECT 1 FROM json_each(watchlists.data, '$.out') AS e
            WHERE e.value IN ('352820', '000660'));
