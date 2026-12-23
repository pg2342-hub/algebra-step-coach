# Algebra step coach

Math practice where code finds the exact line a student went wrong, Claude asks one question about it, and the teacher watches live.

**Try it:** https://pranavgudise.dev/algebra-step-coach/

A student solves an equation one line at a time. The checker compares the solution of each line with the solution of the problem, in exact fractions, and stops at the first line that differs. It also names the likely mistake by replaying common ones on the line above. Claude then writes one question about that step. Code checks the question and rejects it if it finds the answer, or if it uses a number, sum or equation that isn't already in the student's work. The teacher sees every student's lines as they happen, who is stuck and on what, and can ask their own question, silence Claude for a student, or change the next problem.

## Results

| Test | Result |
|---|---|
| Lines a script made wrong, across the 26 problems with one solution | 817 of 817 found |
| Questions that are clear and point at the mistake (27 wrong lines, 2 questions each, 3 runs) | 155 of 162 |
| Questions that give the answer away | 0 of 162 |
| Drafts the code check stopped before a student would see them | 12, about half of them harmless |

Claude wrote 161 of the 162 questions, and one was a prepared one. A second Claude call graded them, with its own instructions. It is the same model, so read these as a rough guide. Five of the seven weak ones were confusing to read and two asked about the wrong part of the step. Every question and grade is in [evals/results.json](evals/results.json). No student has used the app.

## How it fits together

| Folder | What is in it |
|---|---|
| `shared/` | Parser, checker, mistake rules, question guard, next-problem rules, and the class state. Used by the server and the browser. |
| `worker/` | The class server on Cloudflare Workers and D1, and the call to Claude |
| `web/` | Student and teacher screens (React) |
| `evals/` | Wrong work with known answers, the question eval, and its results |
| `docs/` | The built page |

**One list of events.** A class is a list of events (joined, wrote a line, asked for help, was given a question). The server and both screens replay the same list with the same code, so the student and the teacher can't see different versions of the work. The server stores no scores or statuses, which would have to be kept in step.

**Code decides, Claude asks.** Whether a line is right has an exact answer, so a model never gets a say. Claude only writes the question, and code checks that too.

**Limits on the public demo.** Claude calls stop at a daily budget, each address has a daily limit, and classes are deleted after a day. When Claude is off, students get prepared questions. When the server is off, the page runs a class in the browser.

## Run it

```
npm ci
npm test
npx wrangler d1 execute algebra-step-coach --local --file schema.sql
npm run worker                              # class server on :8787
VITE_API=http://localhost:8787 npm run dev  # screens on :5173
```

Put `ANTHROPIC_API_KEY=...` in `.dev.vars` for Claude's questions. Without it you get the prepared ones.

`npm run smoke` walks a class through the server, including who may see and do what. `npx tsx evals/run.ts` runs the question eval and costs money.

## Problems

17 of the 28 practice equations are from [Open Up Resources 6-8 Math](https://access.openupresources.org/curricula/our6-8math-v1/8/students/4/practice_problems.html), Grade 8 Unit 4, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The other 11 were written for this app. Open Up Resources is not involved with this project. The students in the demo are made up.

Code is under the MIT license.
