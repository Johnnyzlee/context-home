-- A child change invalidates a previously rendered cascade confirmation.
-- Keep the parent's content revision and edit timestamp independent.
ALTER TABLE diary_entries ADD COLUMN child_revision integer NOT NULL DEFAULT 1 CHECK (child_revision > 0);
ALTER TABLE thread_events ADD COLUMN child_revision integer NOT NULL DEFAULT 1 CHECK (child_revision > 0);
ALTER TABLE wallet_subscriptions ADD COLUMN child_revision integer NOT NULL DEFAULT 1 CHECK (child_revision > 0);
ALTER TABLE wallet_accounts ADD COLUMN child_revision integer NOT NULL DEFAULT 1 CHECK (child_revision > 0);

-- statement-breakpoint

CREATE FUNCTION advance_child_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Each child belongs to one immutable parent. Updating the parent row in
  -- the same transaction serializes this change with a concurrent DELETE.
  CASE TG_TABLE_NAME
    WHEN 'diary_messages' THEN
      UPDATE diary_entries SET child_revision = child_revision + 1
      WHERE id = COALESCE(NEW.entry_id, OLD.entry_id);
    WHEN 'thread_comments' THEN
      UPDATE thread_events SET child_revision = child_revision + 1
      WHERE id = COALESCE(NEW.event_id, OLD.event_id);
    WHEN 'wallet_subscription_history' THEN
      UPDATE wallet_subscriptions SET child_revision = child_revision + 1
      WHERE id = COALESCE(NEW.subscription_id, OLD.subscription_id);
    WHEN 'wallet_account_topups' THEN
      UPDATE wallet_accounts SET child_revision = child_revision + 1
      WHERE id = COALESCE(NEW.account_id, OLD.account_id);
  END CASE;
  RETURN NULL;
END
$$;

-- statement-breakpoint

CREATE TRIGGER diary_children AFTER INSERT OR UPDATE OR DELETE ON diary_messages
  FOR EACH ROW EXECUTE FUNCTION advance_child_revision();
CREATE TRIGGER event_children AFTER INSERT OR UPDATE OR DELETE ON thread_comments
  FOR EACH ROW EXECUTE FUNCTION advance_child_revision();
CREATE TRIGGER subscription_children AFTER INSERT OR UPDATE OR DELETE ON wallet_subscription_history
  FOR EACH ROW EXECUTE FUNCTION advance_child_revision();
CREATE TRIGGER account_children AFTER INSERT OR UPDATE OR DELETE ON wallet_account_topups
  FOR EACH ROW EXECUTE FUNCTION advance_child_revision();
