CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- Normalize Arabic variants, marks, digits, Unicode compatibility forms and English case.
CREATE FUNCTION lamma_search_normalize(value TEXT) RETURNS TEXT LANGUAGE SQL IMMUTABLE PARALLEL SAFE AS $$
  SELECT lower(trim(regexp_replace(translate(regexp_replace(normalize(value, NFKC), '[ـً-ٰٟ]', '', 'g'), 'إأآٱى٠١٢٣٤٥٦٧٨٩', 'ااااي0123456789'), '\s+', ' ', 'g')))
$$;
-- Candidate lookups; the API applies visibility and block checks in the same query.
CREATE INDEX user_profiles_search_name_trgm ON user_profiles USING gin (lamma_search_normalize(display_name) gin_trgm_ops);
CREATE INDEX user_profiles_search_username_trgm ON user_profiles USING gin (lamma_search_normalize(username) gin_trgm_ops);
CREATE INDEX communities_search_name_trgm ON communities USING gin (lamma_search_normalize(name) gin_trgm_ops);
CREATE INDEX game_definitions_search_slug_trgm ON game_definitions USING gin (lamma_search_normalize(slug) gin_trgm_ops);
