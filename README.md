# Samagama.ai – Crowdsourced FAQ & Discussion Platform

A MERN-stack Q&A platform for the **Vicharanashala Internship (VINS, IIT Ropar)**. Students search a curated FAQ, ask what is not covered, and discuss with peers. A duplicate-detection engine stops repeated questions, and popular questions are promoted by admins into the official FAQ.

## Problem it solves
The same questions (dates, NOC, certificates, mentorship) are asked again and again, and admins answer each one by hand. Samagama.ai gives students one place to find answers, checks new questions against existing ones, and turns real demand into new FAQs.

## Features
**Students**
- Register (email allow-list) and log in with JWT authentication
- Browse and full-text search FAQs grouped by section
- Post questions with a **Duplicate Shield** (below 45% posts, 45–85% warns, 85% or more is blocked)
- Reply, upvote / downvote, and mark a reply as the verified solution
- Report content, edit or soft-delete own posts
- Notifications, Spurti Points (SP), leaderboard, profile and password change
- **Mini Yaksha** chatbot that answers from the FAQ and can post unanswered questions to the community

**Admins**
- Moderation feed for reported questions and replies (dismiss or delete)
- FAQ-requests queue; promote a question to the FAQ with an answer and section, or deny it
- Create, edit and delete FAQs; view original text of deleted posts for audit

## Technologies
| Layer | Technology |
|---|---|
| Frontend | React 18, React Router v6, Axios, custom CSS (dark mode) |
| Backend | Node.js, Express 4 |
| Database | MongoDB, Mongoose 8 |
| Auth | JWT (7-day expiry), bcryptjs |
| NLP | `natural` library with a custom multi-metric scorer |

## Architecture
```
React SPA (:3000)  --/api-->  Express API (:5005)  --Mongoose-->  MongoDB
```
```
Samagama.ai/
├── server.js                    # Express entry point
├── config/allowedEmails.js      # signup allow-list
├── middleware/auth.js           # JWT verification
├── models/                      # User, Admin, FAQ, Question (+replies), Notification
├── routes/                      # auth, faq, questions, notifications
├── utils/duplicateDetection.js  # similarity engine
├── seedFaqs.js                  # seeds 60+ FAQs in 9 sections
└── frontend/src/                # pages, components, context
```
**Similarity score:** Dice on stemmed tokens (28%), overlap (18%), character n-gram cosine (18%), token-map cosine (16%), Jaro-Winkler (12%), LCS ratio (8%).

## Setup and installation
Requires Node.js 16+, npm 7+ and MongoDB (Atlas or local).

1. Clone the repo and create a `.env` file in the root:
```env
MONGO_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/crowdsourced
JWT_SECRET=<a long random string>
PORT=5005
```
2. Install backend dependencies and seed FAQs:
```bash
npm install
node seedFaqs.js
```

## Running the application
```bash
# terminal 1 – backend (http://localhost:5005)
npm run dev

# terminal 2 – frontend (http://localhost:3000, proxies /api to :5005)
cd frontend
npm install
npm start
```
Production build: `cd frontend && npm run build`.
To sign up as a student, the email must be listed in `config/allowedEmails.js`.

## Screenshots
| FAQ Directory | Mini Yaksha chatbot |
|---|---|
| ![FAQ](docs/screenshots/1-faq-directory.png) | ![Chatbot](docs/screenshots/2-mini-yaksha.png) |

| Duplicate Shield | Leaderboard |
|---|---|
| ![Duplicate](docs/screenshots/3-duplicate-shield.png) | ![Leaderboard](docs/screenshots/4-leaderboard.png) |

![Notifications](docs/screenshots/5-notifications.png)

## AI development experience – Code0
I used the **Code0 VS Code extension** as a planning and coding assistant. For each task Code0 produced a plan that I reviewed and approved before any change; plans are recorded in `.code0/tasks/`. I read every diff, ran the relevant checks and tested behaviour by hand.

## Tasks where I used Code0
1. **Secured FAQ mutations** – made FAQ create, update and delete admin-only (checked against the Admin collection) and stored the creator's model on each FAQ. Verified with student, admin and no-token requests.
2. **Security and regression verification** – tested auth, admin-only FAQ actions and question promotion, and audited the other admin routes. Confirmed each reported risk in the route code.
3. **Fixed creator and reporter attribution** – added `refPath` model references for questions, replies, FAQs and reports so User and Admin authors resolve correctly, with regression tests and no data migration.
4. **Model-aware voting and notifications (in progress)** – planned support for User and Admin accounts in votes and notifications; existing flows re-tested.

## Testing
Major workflows were tested through API and UI checks: signup / login, protected routes, admin-only actions, duplicate detection, chatbot, voting, replies and solutions, reports, FAQ promotion, leaderboard and notifications.

## Known limitations
- No automated test suite is bundled yet
- Default admin accounts are seeded in `server.js`; move them to environment variables for real deployment
- No password reset or email verification; signup is limited to an allow-list
- JWT stored in `localStorage`; no rate limiting
- Votes and notifications are not yet model-aware for admin accounts
- Planned: NOC upload, Rosetta journal, offer-letter workflow

## Author
Garaga Dharma Raju
