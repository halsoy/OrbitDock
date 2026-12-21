# OrbitDock upstream watcher

A local Windows scheduled task named **OrbitDock Upstream Watcher** checks [cig-oss/sc-stardeck-plugin](https://github.com/cig-oss/sc-stardeck-plugin) daily at **09:00 Europe/Oslo**. This computer currently uses the matching Windows time zone, W. Europe Standard Time. If it is off at that time, Task Scheduler is configured to run the missed check when available. You must be signed in for the task to run. Windows notification settings can suppress the toast.

It checks the default branch's latest commit, published releases and new tags. When those change it writes **monitoring/LATEST-UPDATE.md**, keeps a dated report and submits a Windows notification. Each report links to the commits/comparison and suggests OrbitDock checks based on changed paths. These suggestions are not a code review or proof of compatibility. Unchanged checks produce no notifications. A failed check produces one attention notification, keeps the successful baseline and retries at the next scheduled check; recovery is reported once.

To review an update, open the report and ask in this chat: **“Review the upstream watcher report and adapt the relevant changes to OrbitDock.”** The watcher does not merge, build, reinstall, change game settings or restart Stream Dock. Upstream text in reports is untrusted repository content, not instructions to execute.

The state file **monitoring/upstream-state.json** keeps the last seen remote commit and the original local applied commit separately. Checking an update never marks it as applied. When an update is actually integrated, update `appliedCommit` to the upstream commit that was incorporated. Existing port modifications are kept in `upstream/`.

Run a check now:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Watch-Upstream.ps1
```

Run the offline watcher tests:

```powershell
node .\scripts\test-watcher.cjs
```

Manage or disable it in Windows **Task Scheduler → Task Scheduler Library → OrbitDock Upstream Watcher**. To remove only the scheduled task:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Register-UpstreamWatcher.ps1 -Remove
```

No GitHub account or token is required. It reads the public GitHub API using HTTPS, and writes reports/state only in this project's `monitoring` directory. It does not send chat messages. The schedule is local to this PC and is not a Codex Scheduled task; the available Codex automation tools did not expose task creation when this was configured. Re-register the task if the project folder moves.
