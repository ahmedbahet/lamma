ALTER TABLE auth_identities ADD COLUMN phone_cipher text;
ALTER TABLE verification_challenges ADD COLUMN phone_cipher text;
