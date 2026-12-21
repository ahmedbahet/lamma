CREATE TABLE staff_metrics (day date PRIMARY KEY, metrics jsonb NOT NULL, computed_at timestamptz NOT NULL DEFAULT now());
CREATE VIEW staff_metric_source AS
WITH activity AS (
 SELECT user_id,created_at AS at FROM sessions WHERE user_id IS NOT NULL
 UNION ALL SELECT user_id,joined_at FROM game_room_members WHERE user_id IS NOT NULL
 UNION ALL SELECT user_id,joined_at FROM social_room_members WHERE joined_at IS NOT NULL
 UNION ALL SELECT sender_id,created_at FROM messages
), cohort AS (
 SELECT DISTINCT u.id, a.at::date-u.created_at::date AS age FROM users u JOIN activity a ON a.user_id=u.id
), social AS (
 SELECT low_id AS id FROM friendships UNION SELECT high_id FROM friendships
 UNION SELECT user_id FROM social_room_members WHERE joined_at IS NOT NULL
 UNION SELECT m.user_id FROM game_room_members m JOIN game_matches g ON g.room_id=m.room_id JOIN game_results r ON r.match_id=g.id WHERE m.user_id IS NOT NULL
), chats AS (
 SELECT conversation_id,count(distinct sender_id) AS participants FROM messages WHERE deleted_at IS NULL GROUP BY conversation_id
)
SELECT jsonb_build_object(
 'newUsers',(SELECT count(*) FROM users WHERE created_at>=current_date),
 'verifiedUsers',(SELECT count(DISTINCT user_id) FROM auth_identities WHERE verified_at IS NOT NULL),
 'activation',(SELECT count(*) FROM social),
 'd1',(SELECT round(100.0*count(*)/nullif((SELECT count(*) FROM users WHERE created_at::date<current_date),0),2) FROM cohort WHERE age=1),
 'd7',(SELECT round(100.0*count(*)/nullif((SELECT count(*) FROM users WHERE created_at::date<=current_date-7),0),2) FROM cohort WHERE age=7),
 'd30',(SELECT round(100.0*count(*)/nullif((SELECT count(*) FROM users WHERE created_at::date<=current_date-30),0),2) FROM cohort WHERE age=30),
 'gamesPerPlayer',(SELECT round(count(*)::numeric/nullif(count(DISTINCT m.user_id),0),2) FROM game_room_members m JOIN game_matches g ON g.room_id=m.room_id JOIN game_results r ON r.match_id=g.id WHERE m.user_id IS NOT NULL),
 'invited',(SELECT count(DISTINCT user_id) FROM social_room_members WHERE invited_at IS NOT NULL AND joined_at IS NOT NULL),
 'hosts',(SELECT count(DISTINCT r.owner_id) FROM social_rooms r WHERE EXISTS(SELECT 1 FROM social_room_members m WHERE m.user_id=r.owner_id AND m.invited_at IS NOT NULL AND m.joined_at<r.created_at)),
 'friends',(SELECT count(*) FROM friendships),
 'chats',(SELECT count(*) FROM chats WHERE participants>=2),
 'creators',(SELECT count(DISTINCT owner_id) FROM stories),
 'viewers',(SELECT count(DISTINCT user_id) FROM story_views),
 'reactions',(SELECT count(*) FROM story_reactions),
 'participants',(SELECT count(DISTINCT user_id) FROM social_room_members WHERE joined_at IS NOT NULL),
 'duration',(SELECT round(avg(extract(epoch FROM left_at-joined_at))) FROM social_room_members WHERE left_at>joined_at),
 'matches',(SELECT count(*) FROM dating_matches WHERE closed_at IS NULL AND low_chat_at IS NOT NULL AND high_chat_at IS NOT NULL HAVING count(*)>=5),
 'payers',(SELECT count(DISTINCT user_id) FROM orders WHERE paid_at IS NOT NULL),
 'revenue',(SELECT coalesce(sum(amount),0) FROM orders WHERE paid_at IS NOT NULL)-(SELECT coalesce(sum(amount),0) FROM refunds),
 'churn',(SELECT count(*) FROM subscriptions WHERE canceled_at IS NOT NULL),
 'response',(SELECT round(avg(extract(epoch FROM first_action-created_at))) FROM (SELECT c.id,c.created_at,min(a.created_at) first_action FROM moderation_cases c JOIN moderation_audit_logs a ON a.case_id=c.id AND a.actor_id IS NOT NULL GROUP BY c.id) times),
 'resolvedAppeals',(SELECT count(*) FROM moderation_cases c WHERE c.state='RESOLVED' AND EXISTS(SELECT 1 FROM moderation_audit_logs a WHERE a.case_id=c.id AND lower(a.operation)='appeal')),
 'reports',(SELECT count(*) FROM moderation_cases),
 'appeals',(SELECT count(*) FROM appeals),
 'failures',(SELECT count(*) FROM orders WHERE status='FAILED'),
 'interactions',(SELECT count(*) FROM chats WHERE participants>=2)+(SELECT count(*) FROM friendships)+(SELECT count(*) FROM game_results)+(SELECT count(*) FROM social_room_members WHERE joined_at IS NOT NULL)
) AS metrics;
