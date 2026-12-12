-- Scan the recent result window when ranking public catalog entries.
CREATE INDEX game_results_created_at_idx ON game_results(created_at);
