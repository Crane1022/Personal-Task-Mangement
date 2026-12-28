# Testing

```
npm test          # unit tests
npm run build
```

Security rules (needs Java and the Firebase CLI):

```
npm i --no-save firebase @firebase/rules-unit-testing
firebase emulators:exec --project demo-tms --only firestore "node --test test/rules.test.js"
```

Component tests:

```
npm i --no-save vitest@2 jsdom @vue/test-utils
npx vitest run --config test/dom/vitest.config.js
```

Try the app with a pretend Firebase on your own computer (nothing reaches the real one):

```
npm run dev:emulator
```

No real emails are sent there. The confirmation link is listed at
`http://127.0.0.1:9099/emulator/v1/projects/demo-tms/oobCodes`. Everything is forgotten when you stop it.

## By hand, with two accounts

1. Create account A, confirm the email, and check that a workspace and a Main board with five columns appear.
2. Create account B in another browser. B must not see A's workspace, tasks or name; A's board address says "You don't have access".
3. A opens Workspace > Members and adds B by email. B gets a notification and sees the workspace.
4. Make B a Viewer: B can look but not add, drag or edit. Make B a Member: B can.
5. B presses Leave: the workspace disappears for B.
6. "Forgot password?" sends a reset email.
