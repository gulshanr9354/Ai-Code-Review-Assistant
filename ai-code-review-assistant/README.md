# AI Code Review Assistant (runs 100% on your laptop)

A local web app: paste code → get an AI score out of 100, a summary, and a
list of findings (Critical/High/Medium/Low). You can also Fix Code, Explain
Code, Copy the report, and Download the code. Sign up / sign in with a
name+password, and your past reviews are saved to your History — all stored
in plain JSON files on your own laptop (no cloud database).

## What's in this folder

```
ai-code-review-assistant/
  backend/
    server.js          <- Express server, all API routes
    db.js               <- reads/writes backend/data/*.json ("database")
    groqClient.js        <- talks to the Groq AI API
    middleware/auth.js   <- checks login token
    package.json
    .env.example         <- copy this to .env and add your Groq key
    data/
      users.json          <- created automatically, stores accounts
      history.json         <- created automatically, stores reviews
  frontend/
    index.html            <- the whole UI (Analyzer / History / Account)
    style.css
    app.js
```

## Step 1 — Install Node.js

You need Node.js 18 or newer (for the built-in `fetch`).
Download from https://nodejs.org if you don't have it. Check with:

```
node -v
```

## Step 2 — Open the project in VS Code

Open the `ai-code-review-assistant` folder in VS Code, then open a terminal
inside VS Code (`Terminal > New Terminal`).

## Step 3 — Install backend dependencies

```
cd backend
npm install
```

## Step 4 — Add your Groq API key

Still inside `backend/`:

```
copy .env.example .env      (Windows)
cp .env.example .env         (Mac/Linux)
```

Open the new `.env` file and paste in your Groq API key:

```
GROQ_API_KEY=your_real_key_here
GROQ_MODEL=llama-3.3-70b-versatile
JWT_SECRET=any_random_long_string_you_like
PORT=5000
```

## Step 5 — Run it

```
npm start
```

You should see:

```
AI Code Review Assistant running!
Open http://localhost:5000 in your browser
```

Open that link in your browser. That's it — frontend and backend are one app.

## How it works

- **Analyze Code** sends your code + chosen language to Groq, asking for a
  JSON score, completeness score, summary, and findings — rendered exactly
  like the dashboard on the right.
- **Fix Code** asks Groq to rewrite the code with bugs fixed, and replaces
  the editor contents so you can re-analyze.
- **Explain Code** asks Groq for a plain-language walkthrough.
- **Copy Report** copies your last analysis as text.
- **Download Code** saves the editor contents as a file with the right
  extension for the selected language.
- **Sign Up / Sign In** (Account tab) creates a password-hashed account in
  `backend/data/users.json` and gives you a login token (kept in your
  browser's localStorage).
- **History** — if you're signed in, every analysis is automatically saved
  to `backend/data/history.json` under your account. If you're not signed
  in, clicking History tells you to sign up first, matching what you asked
  for. You can delete individual entries from the History page.

## Adding more languages

Open `frontend/index.html` and add another `<option>` inside
`#languageSelect`, then add its file extension to the `EXT` map at the top
of `frontend/app.js` (used by Download Code).

## Notes

- This is a local dev setup: passwords are hashed with bcrypt, but there's
  no HTTPS — fine for localhost, not meant to be exposed to the internet
  as-is.
- If Groq returns an error, check that `GROQ_API_KEY` in `.env` is correct
  and that `GROQ_MODEL` is a model your Groq account has access to (see
  https://console.groq.com for the current list).
- Everything resets only if you delete the files in `backend/data/` —
  otherwise your accounts and history persist across restarts.
