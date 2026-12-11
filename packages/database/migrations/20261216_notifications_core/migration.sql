CREATE TABLE notifications (
 id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 source_id UUID NOT NULL UNIQUE, category TEXT NOT NULL CHECK(category IN ('social','messaging','games','dating','rooms','rewards','communities','security','system')),
 kind TEXT NOT NULL CHECK(kind IN ('login','update')), actor_id UUID, conversation_id UUID,
 created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ(3) NOT NULL,
 read_at TIMESTAMPTZ(3), cleared_at TIMESTAMPTZ(3), CHECK(expires_at>created_at)
);
CREATE INDEX notifications_user_id_id_idx ON notifications(user_id,id);
CREATE TABLE notification_preferences (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, settings JSONB NOT NULL
);
CREATE TABLE notification_deliveries (
 id UUID PRIMARY KEY, notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('socket','push','email')), target TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sent','skipped','failed')),
 due_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(), sent_at TIMESTAMPTZ(3),
 UNIQUE(notification_id,channel,target)
);
CREATE INDEX notification_deliveries_state_due_at_idx ON notification_deliveries(state,due_at);
CREATE TABLE push_subscriptions (
 id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL
);
CREATE INDEX push_subscriptions_user_id_idx ON push_subscriptions(user_id);
