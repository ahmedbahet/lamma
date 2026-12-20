CREATE TABLE user_interaction_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  friend_requests VARCHAR(16) NOT NULL DEFAULT 'ANYONE' CHECK (friend_requests IN ('ANYONE','MUTUAL_FRIENDS','NONE')),
  message_requests VARCHAR(16) NOT NULL DEFAULT 'ANYONE' CHECK (message_requests IN ('ANYONE','FRIENDS')),
  incoming_calls VARCHAR(16) NOT NULL DEFAULT 'ANYONE' CHECK (incoming_calls IN ('ANYONE','FRIENDS','NONE')),
  room_invitations VARCHAR(16) NOT NULL DEFAULT 'ANYONE' CHECK (room_invitations IN ('ANYONE','FRIENDS','NONE')),
  share_read_receipts BOOLEAN NOT NULL DEFAULT TRUE
);
