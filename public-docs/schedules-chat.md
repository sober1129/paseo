---
title: Schedules from chat
description: Ask an agent in chat to set up and manage a schedule for you.
nav: Chat
order: 26
category: Schedules
---

# Schedules from chat

You don't have to fill in a form. In any agent chat, just ask, and the agent sets up the schedule for you through [Paseo MCP](/docs/mcp).

Example prompts:

- "Every weekday at 9am, triage new GitHub issues and PRs and summarize what needs attention."
- "Check the release build every 5 minutes until it passes, and fix the cause if it fails."
- "Keep working on this refactor — wake yourself every 20 minutes and continue where you left off."

The agent picks the cron cadence, agent settings, and prompt from what you asked, creates the schedule, and reports back. You can manage a new-agent schedule the same way — "pause the triage schedule", "make the build check run every 2 minutes instead", "run it once now", or "delete it" — or from the [Schedules view](/docs/schedules) and the [CLI](/docs/schedules-cli).

## Bind a task to a conversation

Ask "Bind the weekly review schedule to this conversation." The agent looks up the schedule and calls `bind_schedule` with its ID. A conversation holds one binding; choosing another replaces it. The schedule must be on the same host as the conversation. The binding is saved with the agent on that host, so it survives reopening the same conversation from another device.

You can then say "Move this task to Monday at 9am", "Include release evidence in future reports", or "Run this task once now". The agent first calls `get_bound_schedule` to read the current configuration, then uses the existing schedule tools with the returned ID. Fixing a single run does not change future task instructions unless you ask for that change.

Binding does not change when or where the task runs. Scheduled runs still create their own agents. To unlink the conversation, ask to remove its binding; `bind_schedule` with `id: null` leaves the task running as configured. If the task has been deleted, choose another task explicitly or unlink it.

An agent scheduling itself to wake up later is a **heartbeat**. Over MCP, an agent can create or delete its heartbeat; changing one means deleting it and creating a replacement. This small surface prevents a heartbeat from silently becoming a different job or agent. See [Paseo MCP](/docs/mcp) for the underlying tools.
