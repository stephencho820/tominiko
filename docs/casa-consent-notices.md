# Consent notices
The separate consent notice outbox is triggered only by actual opt-in inserts / deletions. It sends a non-promotional confirmation identifying the sender, topic, action date (Korea), and result. Checks are queued once per two-year anniversary 30 days early, with maintenance and free withdrawal instructions. Campaign and transactional mail are unchanged. Pending messages are sent only to the current verified email matching the consent event; stale checks / changed addresses are skipped. Failed mail is retried. The application never reenrolls anyone.

After applying the migration and publishing the production API route, enable the production-only database scheduler with:
```sql
select cron.schedule('casa-consent-notices','13 */6 * * *','select public.casa_dispatch_consent()');
```
Check the route with an unsigned request (must be 401). Check the first signed request with an empty outbox (must be 200); verify counts and the recent cron status, without exposing email addresses or signing keys. No testing with real customer mail. To pause, use `select cron.unschedule('casa-consent-notices');`. Do not enable this job on database restores or preview branches.
