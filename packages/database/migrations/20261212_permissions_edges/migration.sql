CREATE TABLE user_blocks (
 owner_id uuid REFERENCES users(id),
 target_id uuid REFERENCES users(id),
 created_at timestamptz(3) NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,target_id),
 CHECK(owner_id <> target_id)
);
CREATE TABLE user_mutes (
 owner_id uuid REFERENCES users(id),
 target_id uuid REFERENCES users(id),
 created_at timestamptz(3) NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,target_id),
 CHECK(owner_id <> target_id)
);

