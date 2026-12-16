# Deploy chilldrive to Vercel

The [chilldrive repository](https://github.com/jonvikboi/chilldrive) builds a static WebGL game and a 3D figure viewer. All runtime assets are in Git. The site needs no backend, API keys, database or environment variables.

## First deployment

1. Open [New Project on Vercel](https://vercel.com/new) and sign in with GitHub. Select the Vercel account or team that should own the site.
2. Under **Import Git Repository**, choose **jonvikboi/chilldrive** and click **Import**. If the repo is missing, use the GitHub access settings on that page to grant Vercel access to `chilldrive`, then return to the import list.
3. Choose a project name such as `chilldrive`. Use the repository root and the **Vite** preset. Leave the build overrides alone. [vercel.json](vercel.json) and [package.json](package.json) supply the settings below.
4. Click **Deploy**. Once the deployment is ready, click **Visit** and copy the production URL Vercel assigns.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Root directory | `./` |
| Framework preset | Vite |
| Node.js | `24.x` |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variables | None |

The build type-checks the game and bundles both pages. Vercel serves `dist` as a static site. The asset conversion, Playwright checks and offline export commands are for local use. No routing rewrite is needed.

## Check the site

Append each path to the production URL in a browser with WebGL 2 enabled.

| Path | What to check |
| --- | --- |
| `/` | The drive opens at midnight. Press **C** to cruise or **W** to accelerate. Sound starts with input. |
| `/?road=canyon&sky=midday&toy=deadpool` | Tap Deadpool to test the three springs. Open **Esc → Settings → Bobblehead** to change the figure. |
| `/?road=forest&sky=midnight&weather=rain&toy=ghost` | Check the wipers and brake-light reflections. |
| `/figures/` | Switch between Ghost and Deadpool, rotate the figure and try **Save GLB**. |

## Publish updates

With Vercel's GitHub integration connected, pushes to the production branch trigger a new deployment. For a preview, push a feature branch and check the preview URL before merging to `main`. The **Deployments** tab shows the commit and build logs for each deployment.

## If something fails

- **Build failed** — Open the failed deployment and look at its first build error. Check that the root contains both `package.json` and `package-lock.json`. Install development dependencies because the build uses Vite and TypeScript.
- **The game cannot load scenery** — Check that `/forest/flora.glb` and `/forest/deadpool.glb` return model files. For the viewer, check `/models/ghost.glb` too. Keep the file names and letter case as committed. A catch-all rewrite to the game HTML can break these requests.
- **The game reports WebGL 2 is unavailable** — Enable hardware acceleration and relaunch Chrome or Edge. For slow devices, choose **Esc → Settings → Graphics → Performance**.
- **A preview works but production is old** — Compare the deployment's Git commit with the latest commit on `main`. Make sure the project is linked to the intended repository and production branch.

To reproduce the build locally with Node 24, run the following in a fresh checkout.

```sh
npm ci
npm run build
npm run preview
```

Open the local address printed by Vite. With Chrome installed, `npm run test:production` also checks the built game and verifies both downloads against the committed GLBs.

For platform details see Vercel's [Git integration](https://vercel.com/docs/git), [Vite guide](https://vercel.com/docs/frameworks/frontend/vite), [build settings](https://vercel.com/docs/builds/configure-a-build) and [supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).
