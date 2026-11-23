-- Only this service's trigger: audit_log and audit_log_capture_v1() are shared
-- with the management-service and keep the history.
DROP TRIGGER IF EXISTS audit_transactions ON transactions;
