# Steps to follow when making a change

1. **Sync:** `git checkout main && git pull`
2. **Branch:** `git checkout -b feature/short-name` (e.g. `feature/add-promo-banner`)
3. **Find the right file:**
   - Look / colours / layout → `frontend/src/styles.css` (colours are the variables at the top)
   - Customer pages (home, menu, cart, order tracking) → `frontend/src/App.jsx`
   - Staff dashboard → `frontend/src/Staff.jsx`
   - API routes, validation, database → `backend/index.js`
   - Backend URL / currency symbol / categories → `frontend/src/api.js`
4. **If you add a field or endpoint:** change the backend first (validate it in `cleanItem` or the route), then `api.js`/the page, then update the API table in `README.md`.
5. **Run both apps locally** (see README) and test: add a menu item, order it, change status, send a message, restart the server and confirm data is still there.
6. **Commit small:** `git add . && git commit -m "feat: add promo banner"`
7. **Push and open a Pull Request:** `git push -u origin feature/short-name`; a teammate reviews it.
8. **Merge to main** after approval; Render and Vercel/Netlify redeploy automatically.
9. **Verify live:** `/api/health` works, then repeat the quick test on the live site.
10. **If something breaks:** `git revert <commit>` and push.

Never commit `.env` files or passwords. New environment variables go in `.env.example` and in the Render/Vercel settings.
