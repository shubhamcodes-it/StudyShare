# Fieldnotes

A small full-stack notes sharing app for collecting useful ideas from a community. It includes accounts, searchable public notes, owner-only editing and deletion, comments, and persistent local storage.

## Run it

Requires Node.js 18 or newer. No package installation is needed.

```sh
npm start
```

Open [http://localhost:8000](http://localhost:8000). The first run creates `data/db.json` and adds a handful of sample notes so the library is not empty. Register an account to publish, comment, and manage your own notes. To start with an empty library, stop the server, remove `data/db.json`, and create it again on the next run.

## What's included

- Email and password registration and login, with passwords hashed using Node's `scrypt` and session cookies marked `HttpOnly` and `SameSite=Lax`.
- Public note discovery with full-text search, topic tags, and newest or most-discussed sorting.
- A signed-in dashboard with writing stats, recent notes, comments on your notes, and quick actions.
- Create, edit, and delete your own notes; add comments and remove your own comments. A note's author can also moderate comments on that note.
- Responsive browser UI served by the same Node server; all state is stored locally in a JSON file.

This is a self-contained starter app intended for local development. Sessions are held in memory and end when the server restarts.

