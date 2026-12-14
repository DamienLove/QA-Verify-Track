# QA Verify & Track

[![Web CI](https://github.com/DamienLove/QA-Verify-Track/actions/workflows/web-ci.yml/badge.svg?branch=beta)](https://github.com/DamienLove/QA-Verify-Track/actions/workflows/web-ci.yml)
[![Android CI](https://github.com/DamienLove/QA-Verify-Track/actions/workflows/android-release.yml/badge.svg?branch=beta)](https://github.com/DamienLove/QA-Verify-Track/actions/workflows/android-release.yml)

**QA Verify & Track** is a cross-platform QA assistant designed to streamline the testing workflow for developers and QA engineers. It bridges the gap between GitHub issues/PRs and specific application build numbers, ensuring you are verifying the right fixes on the right build.

## 🚀 Key Features

*   **Build-Aware Issue Tracking:** Automatically filters out issues that were fixed in previous builds. If an issue is marked `fixed v100` and you are testing `v101`, it won't clutter your view.
*   **GitHub Integration:**
    *   **Dashboard:** View Issues and Pull Requests for your configured repositories.
    *   **Actions:** Close, Reopen, and Block issues directly from the UI.
    *   **PR Management:** View PRs, Approve, Merge, and even **resolve file conflicts** directly in the web interface.
*   **AI-Powered Assistance (Gemini):**
    *   **Issue Analysis:** Get AI summaries of bugs, including potential root causes, verification steps, and severity assessments.
    *   **Test Generation:** Automatically generate checklist-style test cases for your app features.
*   **Cross-Platform:**
    *   **Web App:** Full-featured React dashboard.
    *   **Android App:** Manage QA from your device (Jetpack Compose).
    *   **Android Studio Plugin:** Integration for developers (Preview).
*   **Secure & Sync:** Uses Firebase Auth and Firestore to sync your settings and repository configurations across devices.

## 🛠️ Prerequisites

*   **Node.js 18+** (for the Web App)
*   **Java 17** & **Android SDK 34** (for Android App)
*   **Firebase Project:** You need a Firebase project with **Authentication** (Google & Email/Password) and **Firestore** enabled.
*   **GitHub Personal Access Token (PAT):** Required to interact with your repositories (needs `repo` scope).
*   **(Optional) Google Gemini API Key:** For AI features.

## 💻 Web App Setup (Vite + React)

1.  **Install Dependencies:**
    ```bash
    npm install
    ```

2.  **Environment Configuration:**
    Copy `.env.example` to `.env.local` and fill in your keys. `.env.local` is for your machine only and stays untracked. Never commit `.env`.
    ```ini
    # Firebase Web Configuration
    VITE_FIREBASE_API_KEY=...
    VITE_FIREBASE_AUTH_DOMAIN=...
    VITE_FIREBASE_PROJECT_ID=...
    VITE_FIREBASE_STORAGE_BUCKET=...
    VITE_FIREBASE_MESSAGING_SENDER_ID=...
    VITE_FIREBASE_APP_ID=...
    VITE_FIREBASE_MEASUREMENT_ID=...

    # AI Features (Optional)
    VITE_GEMINI_API_KEY=your_gemini_api_key
    ```

3.  **Run Locally:**
    ```bash
    npm run dev
    ```
    Access the app at `http://localhost:5173` (or the port shown in terminal).

4.  **Build & Deploy:**
    ```bash
    npm run build
    ```

    **Production (Vercel):** the web app is served at `https://qa-verify-track.vercel.app`. Vercel reads the security headers from `vercel.json`. The app uses hash routing, so it needs no rewrite rule. The Content-Security-Policy is report-only there: check the browser console for violations, then change the header name to enforce it.

    **Firebase Hosting (optional):** `npm run deploy:hosting` uploads the `dist` folder to the Firebase Hosting site named in `firebase.json`. The headers for that host live in `firebase.json`.

    **Firestore rules:** deploy them on their own:
    ```bash
    npx firebase deploy --only firestore:rules
    ```

    > **Note:** the Firebase project ID is `qa-verify-and-ttack`. The name contains a typo, but the ID is real. Do not "fix" it in `.firebaserc` or `firebase.json` until the project is renamed in the Firebase console.

## 📱 Android App Setup

1.  Open the `androidApp` directory in Android Studio.
2.  Place your `google-services.json` (from Firebase Console) into `androidApp/app/`.
3.  Build and Run:
    ```bash
    cd androidApp
    ./gradlew assembleDebug
    ```

The Android app contains only the native Jetpack Compose UI. It does not bundle a copy of the web app.

## 🧠 AI Features

QA Verify & Track uses Google's Gemini models to enhance your workflow:
*   **Analyze Bug:** Click the "Analyze" chip on any issue card to get a smart summary.
*   **Generate Tests:** In the "Tests" tab, provide a description of your feature to generate a verification checklist.

## 🤝 Contribution

1.  Fork the repository.
2.  Create a feature branch from `beta`.
3.  Rebase on `beta` and make sure `npm run typecheck` and `npm run build` pass.
4.  Submit a Pull Request.

One open PR per theme. Read [.github/BOT_PR_POLICY.md](.github/BOT_PR_POLICY.md).
Pull requests with no activity for 14 days get the `stale` label and close after 7 more days.

## 🔑 GitHub token handling

The GitHub token stays in `sessionStorage` for the open browser tab.
It is never written to Firestore.
Signing out removes the token and the local notes from the device.
After you close the tab, you must enter the token again.

## 📄 License

[MIT](LICENSE)