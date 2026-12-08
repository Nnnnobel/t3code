# Antigravity quota bridge

This optional, single-user bridge feeds the quota sidebar and the detailed Limits page in this unofficial source fork. It calls the official `agy usage --json` command. It does not extract Google credentials or call Google’s private endpoints.

1. Install and sign in to the official Antigravity CLI (1.5.22 or later). Verify that `agy usage --json` returns quota windows for the intended account.
2. Keep a random, bridge-only token in a private file and start the bridge as the same user:

   ```sh
   umask 077
   mkdir -p "$HOME/.config/antigravity-quota"
   openssl rand -hex 32 > "$HOME/.config/antigravity-quota/bearer"
   python3 contrib/antigravity-quota/serve.py \
     --bearer-file "$HOME/.config/antigravity-quota/bearer"
   ```

3. On the same machine, merge this entry into `usageLimitSources` in the client host's `~/.t3/userdata/settings.json`. Keep existing settings, replace the placeholder with the bridge token, and do not commit that file.

   ```json
   {
     "usageLimitSources": {
       "local-antigravity-quota": {
         "kind": "http",
         "label": "Antigravity (local)",
         "url": "http://127.0.0.1:47183/quota",
         "managementKey": "<bridge token>",
         "enabled": true
       }
     }
   }
   ```

The bridge binds to loopback only. If the first CLI read takes longer than the HTTP request, refresh Limits once the read completes. The sidebar reuses the server's quota snapshots; it does not start a second poller.
